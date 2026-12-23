"""Segment views shared by the activity and plan APIs (activity-segments design D5, D7)."""

from collections import defaultdict
from collections.abc import Sequence
from typing import cast

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.domain.segments import match, plan_types, zone_of
from app.domain.training import ActivityLap, ActivitySegment, SegmentCorrection
from app.domain.workout_steps import Segment, StepType


class ProfileSegment(BaseModel):
    type: StepType
    duration_s: float
    intensity: float | None


class PlanMatchOut(BaseModel):
    score: int
    approximate: bool
    workout_name: str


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

    def match(self, aid: str, planned: Sequence[Segment], name: str) -> PlanMatchOut | None:
        def done(source: str) -> list[Segment]:
            return [
                Segment(cast(StepType, r.type), r.duration_s, r.intensity)
                for r in self.rows[aid, source]
            ]

        m = match(planned, done("device"), done("detected"))
        return (
            PlanMatchOut(score=m.score, approximate=m.approximate, workout_name=name) if m else None
        )
