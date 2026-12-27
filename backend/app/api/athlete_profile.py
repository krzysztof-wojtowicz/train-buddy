from datetime import date
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from app.api.deps import SessionDep
from app.domain.training import AthleteProfile

router = APIRouter()

MAX_AGE = 120


class Profile(BaseModel):
    """Both values are sent on save; null clears one."""

    birth_date: date | None
    sex: Literal["male", "female"] | None


@router.get("/athlete-profile", response_model=Profile)
def get_profile(session: SessionDep) -> Profile:
    p = session.get(AthleteProfile, 1)
    if p is None:
        return Profile(birth_date=None, sex=None)
    return Profile.model_validate(p, from_attributes=True)


@router.put("/athlete-profile", response_model=Profile)
def put_profile(body: Profile, session: SessionDep, request: Request) -> Profile:
    born, today = body.birth_date, request.app.state.clock().date()
    if born and (
        born > today
        or (born.year, born.month, born.day) < (today.year - MAX_AGE, today.month, today.day)
    ):
        raise HTTPException(422, f"Birth date must be within the last {MAX_AGE} years")
    session.merge(AthleteProfile(id=1, birth_date=born, sex=body.sex))
    return body
