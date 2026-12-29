from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse

from app.db.engine import read_session
from app.sync.service import SyncStatus, sync_status

router = APIRouter()


@router.get("/sync/status", response_model=SyncStatus)
def status(request: Request) -> SyncStatus:
    worker = request.app.state.worker
    with read_session(request.app.state.engine) as s:
        return sync_status(
            s,
            configured=worker is not None,
            running=bool(worker and worker.running),
            garmin_configured=bool(request.app.state.settings.garmin_api_key),
        )


@router.post("/sync", status_code=202)
def trigger(request: Request) -> JSONResponse:
    worker = request.app.state.worker
    if worker is None:
        raise HTTPException(status_code=409, detail="Sync is not configured")
    result: Literal["started", "already_running"] = worker.trigger()
    return JSONResponse({"status": result}, status_code=202)
