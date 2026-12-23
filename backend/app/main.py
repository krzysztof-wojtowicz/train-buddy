import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.api import activities, health, load, plan, season, sports, stats, sync, wellness
from app.core.config import Settings
from app.core.logging import configure_logging
from app.db.engine import make_engine
from app.db.migrate import upgrade_to_head
from app.integrations.intervals import IntervalsClient
from app.sync.service import SyncService
from app.sync.store import fill_missing
from app.sync.worker import SyncWorker


def create_app(settings: Settings | None = None, client: IntervalsClient | None = None) -> FastAPI:
    if settings is None:
        try:
            settings = Settings()
        except ValidationError as e:
            names = ", ".join(str(err["loc"][0]) for err in e.errors())
            logging.getLogger("app").error("Invalid configuration: %s", names)
            raise
    configure_logging(settings)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        settings.data_dir.mkdir(parents=True, exist_ok=True)
        engine = make_engine(settings.db_path)
        upgrade_to_head(engine)  # failing hard here aborts startup
        with Session(engine) as session, session.begin():
            fill_missing(session, settings.data_dir)
        app.state.engine = engine
        worker = None
        api_client = None
        if settings.sync_configured:
            assert settings.intervals_athlete_id and settings.intervals_api_key
            api_client = client or IntervalsClient(
                settings.intervals_athlete_id, settings.intervals_api_key
            )
            service = SyncService(engine, settings.data_dir, api_client)
            worker = SyncWorker(service, settings.intervals_poll_minutes * 60)
            worker.start()
        app.state.worker = worker
        app.state.intervals = api_client
        yield
        if worker:
            worker.stop()
        engine.dispose()

    app = FastAPI(title="train-buddy", lifespan=lifespan)
    app.state.settings = settings
    app.add_middleware(GZipMiddleware, minimum_size=1000)

    api = APIRouter(prefix="/api")
    api.include_router(health.router)
    api.include_router(sports.router)
    api.include_router(sync.router)
    api.include_router(activities.router)
    api.include_router(load.router)
    api.include_router(plan.router)
    api.include_router(season.router)
    api.include_router(stats.router)
    api.include_router(wellness.router)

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
