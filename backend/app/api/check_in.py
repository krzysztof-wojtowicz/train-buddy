from datetime import UTC, date, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.api.deps import SessionDep
from app.api.wellness import MAX_DAYS
from app.domain.check_in import CheckIn

router = APIRouter()

MAX_NOTE = 500


class CheckInIn(BaseModel):
    energy: int | None = Field(default=None, ge=1, le=5)
    soreness: int | None = Field(default=None, ge=1, le=5)
    stress: int | None = Field(default=None, ge=1, le=5)
    mood: int | None = Field(default=None, ge=1, le=5)
    alcohol: int | None = Field(default=None, ge=0, le=2)
    note: str = Field(default="", max_length=MAX_NOTE)


class CheckInOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    date: date
    energy: int | None
    soreness: int | None
    stress: int | None
    mood: int | None
    alcohol: int | None = Field(description="The day before: 0 none, 1 some, 2 a lot")
    note: str
    updated_at: datetime | None


def check_ins(session: Session, start: date, end: date) -> list[CheckInOut]:
    answers = (CheckIn.energy, CheckIn.soreness, CheckIn.stress, CheckIn.mood, CheckIn.alcohol)
    # A check-in cleared again stays stored; it counts as none.
    filled = or_(*(a.is_not(None) for a in answers), CheckIn.note != "")
    rows = session.scalars(
        select(CheckIn).where(CheckIn.date.between(start, end), filled).order_by(CheckIn.date)
    )
    return [CheckInOut.model_validate(r) for r in rows]


@router.get("/check-ins", response_model=list[CheckInOut])
def history(
    session: SessionDep,
    start: Annotated[date, Query(alias="from")],
    end: Annotated[date, Query(alias="to")],
) -> list[CheckInOut]:
    if end < start or (end - start).days >= MAX_DAYS:
        raise HTTPException(status_code=422, detail=f"Range must be 1 to {MAX_DAYS} days")
    return check_ins(session, start, end)


@router.get("/check-in/{day}", response_model=CheckInOut)
def get_check_in(day: date, session: SessionDep) -> CheckInOut:
    if row := session.get(CheckIn, day):
        return CheckInOut.model_validate(row)
    empty = CheckInIn().model_dump()
    return CheckInOut(date=day, updated_at=None, **empty)


@router.put("/check-in/{day}", response_model=CheckInOut)
def put_check_in(day: date, body: CheckInIn, request: Request, session: SessionDep) -> CheckInOut:
    # One day of slack: the phone may be a time zone ahead of the server.
    if day > request.app.state.clock().date() + timedelta(days=1):
        raise HTTPException(status_code=422, detail="A check-in cannot be in the future")
    row = session.merge(CheckIn(date=day, updated_at=datetime.now(UTC), **body.model_dump()))
    return CheckInOut.model_validate(row)
