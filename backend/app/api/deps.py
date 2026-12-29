from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.db.engine import read_session


def get_session(request: Request) -> Iterator[Session]:
    """One transaction per request; a GET never waits for a write and cannot make one."""
    new = read_session if request.method == "GET" else Session
    with new(request.app.state.engine) as session, session.begin():
        yield session


SessionDep = Annotated[Session, Depends(get_session)]
