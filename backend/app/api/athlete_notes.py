from datetime import UTC, datetime

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.api.deps import SessionDep
from app.domain.goals import AthleteNotes

router = APIRouter()

MAX_LENGTH = 4000


class NotesIn(BaseModel):
    text: str = Field(max_length=MAX_LENGTH)


class NotesOut(BaseModel):
    text: str
    updated_at: datetime | None


@router.get("/athlete-notes", response_model=NotesOut)
def get_notes(session: SessionDep) -> NotesOut:
    n = session.get(AthleteNotes, 1)
    return NotesOut(text=n.text if n else "", updated_at=n.updated_at if n else None)


@router.put("/athlete-notes", response_model=NotesOut)
def put_notes(body: NotesIn, session: SessionDep) -> NotesOut:
    n = session.get(AthleteNotes, 1)
    if n is None:
        n = AthleteNotes(id=1)
        session.add(n)
    n.text, n.updated_at = body.text, datetime.now(UTC)
    return NotesOut(text=n.text, updated_at=n.updated_at)
