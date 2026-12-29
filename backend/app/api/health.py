from typing import Literal

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app import __version__

router = APIRouter()


class Health(BaseModel):
    version: str
    database: Literal["ok", "error"]
    schema_revision: str | None = None


@router.get("/health", response_model=Health)
def health(request: Request) -> Health | JSONResponse:
    try:
        with request.app.state.engine.connect().execution_options(read_only=True) as conn:
            row = conn.execute(text("SELECT version_num FROM alembic_version")).fetchone()
    except SQLAlchemyError:
        body = Health(version=__version__, database="error")
        return JSONResponse(body.model_dump(), status_code=503)
    return Health(version=__version__, database="ok", schema_revision=row[0] if row else None)
