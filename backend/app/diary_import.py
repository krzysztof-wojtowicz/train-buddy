"""Import of a prepared diary: python -m app.diary_import <file> (training-diary-import)."""

import datetime as dt
import json
import sys
from collections import Counter, defaultdict
from collections.abc import Callable
from dataclasses import replace
from pathlib import Path
from typing import Any, Self

from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator
from sqlalchemy import Engine, select
from sqlalchemy.orm import Session

from app.api.load import ActivityRow, activity_rows
from app.api.plan import WorkoutIn, add_workout, match_rows
from app.core.config import Settings
from app.db.engine import make_engine
from app.db.migrate import upgrade_to_head
from app.db.thresholds import thresholds
from app.domain.feedback import annotation_for, livelox_url, set_sport_override
from app.domain.plan import SCRAP_S, PlannedWorkout
from app.domain.sports import Sport
from app.domain.training import Activity
from app.domain.workout_steps import estimate
from app.sync.store import save_segments

NOTE_MAX = 4000
LABELS = {
    "workouts": "Workouts added",
    "matched": "Workouts of the file with an activity",
    "comments": "Comments stored",
    "feel": "Feel values stored",
    "notes": "Comments added to workout notes",
    "left_out": "Comments left out, no workout or activity on the day",
    "sports": "Activities given another sport",
    "livelox": "Livelox links stored",
}


class DiaryError(Exception):
    """Its text is shown to the user: no text of the diary."""


class DiaryWorkout(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sport_key: str
    name: str
    note: str = ""
    steps: list[Any] = []
    comment: str | None = Field(None, min_length=1, max_length=2000)


class DiaryDay(BaseModel):
    model_config = ConfigDict(extra="forbid")
    date: dt.date
    comment: str | None = Field(None, min_length=1, max_length=2000)
    feel: int | None = Field(None, ge=1, le=5)
    workouts: list[DiaryWorkout] = []

    @model_validator(mode="after")
    def _distinct(self) -> Self:
        if len({(w.sport_key, w.name) for w in self.workouts}) < len(self.workouts):
            raise ValueError("two workouts with the same sport and name")
        return self

    def planned(self, w: DiaryWorkout) -> WorkoutIn:
        return WorkoutIn.model_validate(
            {"date": self.date, **w.model_dump(include={"sport_key", "name", "note", "steps"})}
        )


def read_diary(path: Path, today: dt.date) -> list[DiaryDay]:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))["days"]
        entries = [(str(d["date"]), d) for d in raw]
    except (OSError, ValueError, KeyError, TypeError) as e:
        raise DiaryError("This is not a diary file") from e
    days = []
    for label, entry in entries:
        try:
            day = DiaryDay.model_validate(entry)
            for w in day.workouts:  # the same rules as in the app
                day.planned(w)
        except ValidationError as e:
            first = e.errors(include_input=False, include_url=False)[0]
            where = ".".join(map(str, first["loc"]))
            raise DiaryError(f"{label[:10]}: {where} {first['msg']}") from e
        if day.date >= today:
            raise DiaryError(f"{day.date} is not in the past")
        days.append(day)
    return days


def read_by_activity(path: Path, key: str) -> dict[str, str]:
    """Text per activity ID; read_diary has checked that the file is JSON with days."""
    texts = json.loads(path.read_text(encoding="utf-8")).get(key, {})
    if not isinstance(texts, dict) or not all(isinstance(v, str) for v in texts.values()):
        raise DiaryError(f"{key} must map activity IDs to texts")
    return texts


def _set_sports(s: Session, wanted: dict[str, str], sports: dict[str, Sport]) -> int:
    """Only where the user has not chosen a sport; unknown activities are passed over."""
    done = 0
    for activity_id, key in wanted.items():
        if key not in sports:
            raise DiaryError(f"{activity_id}: unknown sport {key}")
        a = s.get(Activity, activity_id)
        if a is None or a.sport_key == key or (a.annotation and a.annotation.sport_key):
            continue
        family = sports[a.sport_key].family
        set_sport_override(s, a, key)
        if sports[key].family != family and a.detail_status != "pending":
            save_segments(s, a)
        done += 1
    return done


def _set_livelox(s: Session, links: dict[str, str]) -> int:
    done = 0
    for activity_id, text in links.items():
        try:
            url = livelox_url(text)
        except ValueError as e:
            raise DiaryError(f"{activity_id}: not a Livelox link") from e
        a = s.get(Activity, activity_id)
        if a is not None and not annotation_for(s, a).livelox_url:
            annotation_for(s, a).livelox_url = url
            done += 1
    return done


def store_diary(
    engine: Engine,
    days: list[DiaryDay],
    now: dt.datetime,
    set_sports: dict[str, str] | None = None,
    livelox: dict[str, str] | None = None,
) -> Counter[str]:
    """One transaction; a second run of the same file changes nothing (design D3, D6)."""
    done: Counter[str] = Counter()
    with Session(engine) as s, s.begin():
        sports = {x.key: x for x in s.scalars(select(Sport))}
        done["sports"] = _set_sports(s, set_sports or {}, sports)
        done["livelox"] = _set_livelox(s, livelox or {})
        acts: defaultdict[dt.date, list[ActivityRow]] = defaultdict(list)
        for a in activity_rows(s):
            acts[a.day].append(a)
        for day in days:
            _store_day(s, day, acts[day.date], sports, now, done)
    return done


def _store_day(
    s: Session,
    day: DiaryDay,
    acts: list[ActivityRow],
    sports: dict[str, Sport],
    now: dt.datetime,
    done: Counter[str],
) -> None:
    q = select(PlannedWorkout).where(
        PlannedWorkout.date == day.date, PlannedWorkout.deleted.is_(False)
    )
    known = {(w.sport_key, w.name): w for w in s.scalars(q)}
    planned: list[tuple[PlannedWorkout, str | None]] = []
    for entry in day.workouts:
        w = known.get((entry.sport_key, entry.name))
        if w is None:
            if entry.sport_key not in sports:
                raise DiaryError(f"{day.date}: unknown sport {entry.sport_key}")
            w = add_workout(s, day.planned(entry), now)
            done["workouts"] += 1
        planned.append((w, entry.comment))
    rows = list(s.scalars(q.order_by(PlannedWorkout.position, PlannedWorkout.id)))
    acts = _link_in_order(s, rows, acts, sports)
    durations: dict[int, int | None] = {}
    for w in rows:
        est = estimate(w.steps, thresholds(s, sports[w.sport_key].family, now.date()))
        durations[w.id] = est.duration_s if est else None
    match = match_rows(rows, acts, sports, durations)
    done["matched"] += sum(w.id in match for w, _ in planned)

    for w, comment in planned:
        if comment and w.id in match:
            _comment(s, match[w.id], comment, done)
        elif comment:
            _to_note(w, comment, done)
    fulfilling = {match[w.id] for w, _ in planned if w.id in match}
    main = max(
        acts,
        key=lambda a: (a.id in fulfilling, sports[a.sport_key].family != "gym", a.moving_s, a.id),
        default=None,
    )
    if main is not None:
        if day.comment:
            _comment(s, main.id, day.comment, done)
        if day.feel and main.feel is None:
            annotation_for(s, s.get_one(Activity, main.id)).feel = day.feel
            done["feel"] += 1
    elif day.comment and planned:
        _to_note(planned[0][0], day.comment, done)
    elif day.comment:
        done["left_out"] += 1


def _link_in_order(
    s: Session, rows: list[PlannedWorkout], acts: list[ActivityRow], sports: dict[str, Sport]
) -> list[ActivityRow]:
    """Two sessions of a day take its recordings in order (design D4)."""
    links: dict[str, int] = {}
    for family in {sports[w.sport_key].family for w in rows}:
        ws = [w for w in rows if sports[w.sport_key].family == family]
        mine = [a for a in acts if sports[a.sport_key].family == family]
        long = sorted((a for a in mine if a.moving_s >= SCRAP_S), key=lambda a: (a.start, a.id))
        chosen = {a.workout_link for a in acts} & {0, *(w.id for w in ws)}
        if len(ws) < 2 or len(ws) != len(long) or chosen:
            continue
        for w, a in zip(ws, long, strict=True):
            annotation_for(s, s.get_one(Activity, a.id)).workout_link = w.id
            links[a.id] = w.id
    return [replace(a, workout_link=links.get(a.id, a.workout_link)) for a in acts]


def _comment(s: Session, activity_id: str, text: str, done: Counter[str]) -> None:
    annotation = annotation_for(s, s.get_one(Activity, activity_id))
    if not annotation.comment:
        annotation.comment = text
        done["comments"] += 1


def _to_note(w: PlannedWorkout, text: str, done: Counter[str]) -> None:
    if not w.note.endswith(text):
        w.note = f"{w.note}\n\n{text}".strip()[:NOTE_MAX]
        done["notes"] += 1


def main(argv: list[str], out: Callable[[str], object] = print) -> int:
    if len(argv) != 1:
        out("Usage: python -m app.diary_import <diary.json>")
        return 2
    db = Settings().db_path
    now = dt.datetime.now(dt.UTC)
    try:
        if not db.exists():
            raise DiaryError("There is no database yet: start the service first")
        days = read_diary(Path(argv[0]), now.date())
        sports, livelox = (read_by_activity(Path(argv[0]), k) for k in ("sports", "livelox"))
        engine = make_engine(db)
        try:
            upgrade_to_head(engine)
            done = store_diary(engine, days, now, sports, livelox)
        finally:
            engine.dispose()
    except DiaryError as e:
        out(f"{e}. Nothing was changed.")
        return 1
    for key, label in LABELS.items():
        out(f"{label}: {done[key]}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
