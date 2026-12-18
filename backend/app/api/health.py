import sqlite3
from contextlib import closing
from typing import Literal

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app import __version__

router = APIRouter()


class Health(BaseModel):
    version: str
    database: Literal["ok", "error"]
    schema_revision: str | None = None


@router.get("/health", response_model=Health)
def health(request: Request) -> Health | JSONResponse:
    try:
        # shortcut: raw sqlite3 until group 3's engine replaces it. mode=rw never creates the file.
        uri = f"file:{request.app.state.settings.db_path}?mode=rw"
        with closing(sqlite3.connect(uri, uri=True)) as db:
            db.execute("SELECT 1")
            try:
                row = db.execute("SELECT version_num FROM alembic_version").fetchone()
            except sqlite3.OperationalError:  # no migrations applied yet
                row = None
    except sqlite3.Error:
        body = Health(version=__version__, database="error")
        return JSONResponse(body.model_dump(), status_code=503)
    return Health(version=__version__, database="ok", schema_revision=row[0] if row else None)
