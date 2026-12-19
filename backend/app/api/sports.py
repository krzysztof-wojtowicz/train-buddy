from collections.abc import Iterator
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.domain.sports import Sport, SportMapping, set_mapping

router = APIRouter()


def get_session(request: Request) -> Iterator[Session]:
    with Session(request.app.state.engine) as session, session.begin():
        yield session


SessionDep = Annotated[Session, Depends(get_session)]


class SportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    key: str
    name: str
    family: str
    has_gps: bool
    indoor: bool


class MappingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    source: str
    external_type: str
    sport_key: str
    auto: bool


class MappingIn(BaseModel):
    sport_key: str


@router.get("/sports", response_model=list[SportOut])
def list_sports(session: SessionDep) -> list[Sport]:
    return list(session.scalars(select(Sport).order_by(Sport.key)))


@router.get("/sport-mappings", response_model=list[MappingOut])
def list_mappings(session: SessionDep) -> list[SportMapping]:
    return list(
        session.scalars(
            select(SportMapping).order_by(SportMapping.source, SportMapping.external_type)
        )
    )


@router.put("/sport-mappings/{source}/{external_type}", response_model=MappingOut)
def put_mapping(
    source: str, external_type: str, body: MappingIn, session: SessionDep
) -> SportMapping:
    try:
        return set_mapping(session, source, external_type, body.sport_key)
    except KeyError:
        raise HTTPException(status_code=422, detail=f"Unknown sport: {body.sport_key}") from None
