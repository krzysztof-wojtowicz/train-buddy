import logging
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
from pydantic import ValidationError
from sqlalchemy.orm import Session
from starlette.routing import Route

from app.api import (
    activities,
    athlete_notes,
    athlete_profile,
    calendar_feed,
    check_in,
    goals,
    health,
    load,
    notifications,
    performance,
    plan,
    readiness,
    season,
    sports,
    stats,
    sync,
    weather,
    wellness,
)
from app.core.access import AccessGuard
from app.core.config import Settings
from app.core.logging import configure_logging
from app.db.engine import make_engine
from app.db.migrate import upgrade_to_head
from app.integrations.garmin import GarminClient
from app.integrations.intervals import IntervalsClient
from app.integrations.open_meteo import OpenMeteoClient
from app.integrations.web_push import WebPushClient
from app.mcp.server import McpEndpoint, create_mcp, local_now, transport_security
from app.notify import Notifier
from app.sync.garmin import GarminService
from app.sync.service import SyncService
from app.sync.store import fill_missing
from app.sync.worker import SyncWorker


def create_app(
    settings: Settings | None = None,
    client: IntervalsClient | None = None,
    clock: Callable[[], datetime] = local_now,
    garmin: GarminClient | None = None,
    weather_client: OpenMeteoClient | None = None,
    push_client: WebPushClient | None = None,
) -> FastAPI:
    if settings is None:
        try:
            settings = Settings()
        except ValidationError as e:
            names = ", ".join(
                str(err["loc"][0]) if err["loc"] else err["msg"] for err in e.errors()
            )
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
            garmin_service = None
            if settings.garmin_api_key:
                garmin_service = GarminService(
                    engine, garmin or GarminClient(settings.garmin_api_key)
                )
            worker = SyncWorker(service, settings.intervals_poll_minutes * 60, garmin_service)
            worker.start()
        app.state.worker = worker
        app.state.intervals = api_client
        notifier = Notifier(engine, app.state.push, clock)
        notifier.start()
        # A session manager runs only once, so each startup builds a new one.
        mcp.streamable_http_app(
            stateless_http=True,
            json_response=True,
            transport_security=transport_security(settings.public_host),
        )
        async with mcp.session_manager.run():
            yield
        notifier.stop()
        if worker:
            worker.stop()
        engine.dispose()

    app = FastAPI(title="runtime", lifespan=lifespan)
    app.state.settings = settings
    app.state.clock = clock
    app.state.weather = weather_client or OpenMeteoClient()
    app.state.forecasts = {}
    app.state.push = push_client or WebPushClient()
    app.add_middleware(GZipMiddleware, minimum_size=1000)
    if settings.env == "prod" or settings.public_host:
        app.add_middleware(AccessGuard, settings=settings)  # the last one added runs first

    api = APIRouter(prefix="/api")
    api.include_router(health.router)
    api.include_router(sports.router)
    api.include_router(sync.router)
    api.include_router(activities.router)
    api.include_router(athlete_notes.router)
    api.include_router(athlete_profile.router)
    api.include_router(calendar_feed.router)
    api.include_router(check_in.router)
    api.include_router(goals.router)
    api.include_router(load.router)
    api.include_router(notifications.router)
    api.include_router(performance.router)
    api.include_router(plan.router)
    api.include_router(readiness.router)
    api.include_router(season.router)
    api.include_router(stats.router)
    api.include_router(weather.router)
    api.include_router(wellness.router)

    # Must stay the last route registered on this router, or it shadows the real ones.
    @api.api_route("/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
    def api_not_found(path: str) -> None:
        raise HTTPException(status_code=404, detail="Not found")

    app.include_router(api)

    # A plain route: a mount would match only "/mcp/" and leave "/mcp" to the frontend catch-all
    # (design D1).
    mcp = create_mcp(app.state, clock)
    app.router.routes.append(Route("/mcp", McpEndpoint(mcp)))

    static = settings.static_dir.resolve()
    if static.is_dir():

        @app.get("/{path:path}", include_in_schema=False)
        def spa(path: str) -> FileResponse:
            file = (static / path).resolve()
            if file.is_file() and file.is_relative_to(static):
                return FileResponse(file)
            return FileResponse(static / "index.html")

    return app
