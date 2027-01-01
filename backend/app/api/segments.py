"""Segment views shared by the activity and plan APIs (activity-segments design D5, D7)."""

from collections import defaultdict
from collections.abc import Sequence
from typing import Literal, cast

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.domain.segments import DoneSegment, Match, match, plan_types, zone_of
from app.domain.training import ActivityLap, ActivitySegment, SegmentCorrection
from app.domain.workout_steps import Estimate, Segment, Step, StepType, flat_steps, target_text


class ProfileSegment(BaseModel):
    type: StepType
    duration_s: float
    intensity: float | None


class PlanMatchOut(BaseModel):
    score: int
    approximate: bool
    workout_name: str


class PlanStepOut(ProfileSegment):
    target: str | None
    lap: bool  # press-lap step: its duration is only a planned default
    distance_m: float | None  # of a distance step: its duration is then derived


class PlanCompareOut(BaseModel):
    workout_name: str
    planned_duration_s: int
    planned_load: int
    steps: list[PlanStepOut]
    source: Literal["device", "detected"] | None
    step_scores: list[int | None] | None  # one per step, None when nothing can be compared
    done: list["SegmentOut"] | None  # the recorded part of each step, extra laps joined


class SegmentOut(ProfileSegment):
    idx: int
    start_offset_s: float
    moving_s: float | None  # laps only
    distance_m: float | None
    avg_speed: float | None
    avg_hr: float | None
    max_hr: float | None
    avg_power: float | None
    avg_cadence: float | None
    ascent_m: float | None
    zone: int | None
    corrected: bool


def match_out(m: Match | None, name: str) -> PlanMatchOut | None:
    return PlanMatchOut(score=m.score, approximate=m.approximate, workout_name=name) if m else None


def _join(rows: Sequence[SegmentOut]) -> SegmentOut:
    """Laps that belong to one planned step, as one row."""
    if len(rows) == 1:
        return rows[0]

    def mean(name: str) -> float | None:
        got = [(v, r.duration_s) for r in rows if (v := getattr(r, name)) is not None]
        total = sum(w for _, w in got)
        return sum(v * w for v, w in got) / total if total else None

    def total(name: str) -> float | None:
        got = [v for r in rows if (v := getattr(r, name)) is not None]
        return sum(got) if got else None

    intensity = mean("intensity")
    return rows[0].model_copy(
        update={
            **{k: total(k) for k in ("duration_s", "moving_s", "distance_m", "ascent_m")},
            **{k: mean(k) for k in ("avg_speed", "avg_hr", "avg_power", "avg_cadence")},
            "max_hr": max((r.max_hr for r in rows if r.max_hr is not None), default=None),
            "intensity": intensity,
            "zone": None if intensity is None else zone_of(intensity),
        }
    )


class Stored:
    """Segments and corrections of some activities, read in two queries."""

    def __init__(self, session: Session, ids: Sequence[str]) -> None:
        self.session = session
        self.rows: defaultdict[tuple[str, str], list[ActivitySegment]] = defaultdict(list)
        self.corr: dict[tuple[str, str, int], str] = {}
        if not ids:
            return
        for s in session.scalars(
            select(ActivitySegment)
            .where(ActivitySegment.activity_id.in_(ids))
            .order_by(ActivitySegment.idx)
        ):
            self.rows[s.activity_id, s.source].append(s)
        for c in session.scalars(
            select(SegmentCorrection).where(SegmentCorrection.activity_id.in_(ids))
        ):
            self.corr[c.activity_id, c.source, c.idx] = c.type

    def typed(
        self, aid: str, source: str, planned: Sequence[Segment] = ()
    ) -> list[tuple[ActivitySegment, StepType, bool]]:
        """Rows with their type: correction > plan (device only) > classified."""
        rows = self.rows[aid, source]
        plan = plan_types(planned, len(rows)) if source == "device" and planned else None
        out: list[tuple[ActivitySegment, StepType, bool]] = []
        for i, r in enumerate(rows):  # idx may have gaps; plan is by position
            fixed = self.corr.get((aid, source, r.idx))
            t = fixed or (plan[i] if plan else r.type)
            out.append((r, cast(StepType, t), fixed is not None))
        return out

    def profile(self, aid: str, planned: Sequence[Segment] = ()) -> list[ProfileSegment]:
        source = "device" if self.rows[aid, "device"] else "detected"
        return [
            ProfileSegment(type=t, duration_s=r.duration_s, intensity=r.intensity)
            for r, t, _ in self.typed(aid, source, planned)
        ]

    def segments(self, aid: str, source: str, planned: Sequence[Segment] = ()) -> list[SegmentOut]:
        laps = (
            {
                lap.idx: lap
                for lap in self.session.scalars(
                    select(ActivityLap).where(ActivityLap.activity_id == aid)
                )
            }
            if source == "device"
            else {}
        )
        return [
            SegmentOut(
                idx=r.idx,
                type=t,
                corrected=corrected,
                start_offset_s=r.start_offset_s,
                duration_s=r.duration_s,
                moving_s=lap.moving_s if (lap := laps.get(r.idx)) else None,
                distance_m=r.distance_m,
                avg_speed=r.avg_speed,
                avg_hr=r.avg_hr,
                max_hr=lap.max_hr if lap else None,
                avg_power=r.avg_power,
                avg_cadence=lap.avg_cadence if lap else None,
                ascent_m=lap.ascent_m if lap else None,
                intensity=r.intensity,
                zone=None if r.intensity is None else zone_of(r.intensity),
            )
            for r, t, corrected in self.typed(aid, source, planned)
        ]

    def scored(self, aid: str, planned: Sequence[Segment]) -> Match | None:
        def done(source: str) -> list[DoneSegment]:
            return [
                DoneSegment(
                    t,
                    r.duration_s,
                    r.intensity,
                    distance_m=r.distance_m,
                    hr=r.hr_intensity,
                    pace=r.pace_intensity,
                )
                for r, t, _ in self.typed(aid, source)
            ]

        return match(planned, done("device"), done("detected"))

    def match(self, aid: str, planned: Sequence[Segment], name: str) -> PlanMatchOut | None:
        m = self.scored(aid, planned)
        return match_out(m, name)

    def compare(
        self,
        m: Match | None,
        est: Estimate,
        steps: Sequence[Step],
        swim: bool,
        name: str,
        rows: Sequence[SegmentOut] = (),  # of the paired source
    ) -> PlanCompareOut:
        times = m.planned_s if m and m.planned_s else [g.duration_s for g in est.segments]
        return PlanCompareOut(
            workout_name=name,
            planned_duration_s=round(sum(t or 0 for t in times)),
            planned_load=est.load,
            steps=[
                PlanStepOut(
                    type=g.type,
                    duration_s=t or 0,
                    distance_m=g.distance_m,
                    intensity=g.intensity,
                    target=target_text(st.target, swim) if st.target else None,
                    lap=st.length.unit == "lap",
                )
                for st, g, t in zip(flat_steps(steps), est.segments, times, strict=True)
            ],
            source=m.source if m else None,  # None: nothing recorded to compare
            step_scores=list(m.steps) if m and m.steps else None,
            done=[_join(rows[g.start : g.stop]) for g in m.groups] if m and m.groups else None,
        )
