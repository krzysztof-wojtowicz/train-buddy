import logging

from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import ValidationError

from app.api import health
from app.core.config import Settings
from app.core.logging import configure_logging


def create_app(settings: Settings | None = None) -> FastAPI:
    if settings is None:
        try:
            settings = Settings()
        except ValidationError as e:
            names = ", ".join(str(err["loc"][0]) for err in e.errors())
            logging.getLogger("app").error("Invalid configuration: %s", names)
            raise
    configure_logging(settings)
    app = FastAPI(title="train-buddy")
    app.state.settings = settings

    api = APIRouter(prefix="/api")
    api.include_router(health.router)

    # Must stay the last route registered on this router, or it shadows the real ones.
    @api.api_route("/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
    def api_not_found(path: str) -> None:
        raise HTTPException(status_code=404, detail="Not found")

    app.include_router(api)

    static = settings.static_dir.resolve()
    if static.is_dir():

        @app.get("/{path:path}", include_in_schema=False)
        def spa(path: str) -> FileResponse:
            file = (static / path).resolve()
            if file.is_file() and file.is_relative_to(static):
                return FileResponse(file)
            return FileResponse(static / "index.html")

    return app
