import os
from datetime import date
from pathlib import Path


def raw_dir(data_dir: Path, kind: str, day: date) -> Path:
    return data_dir / "raw" / kind / f"{day:%Y}" / f"{day:%m}"


def store_raw(data_dir: Path, kind: str, day: date, item_id: str, ext: str, content: bytes) -> Path:
    """Write `raw/<kind>/YYYY/MM/<id>.<ext>`, replacing any existing file as a whole."""
    for part in (kind, item_id, ext):
        if not part or "/" in part or "\\" in part or part.startswith("."):
            raise ValueError(f"invalid raw path component: {part!r}")
    path = raw_dir(data_dir, kind, day) / f"{item_id}.{ext}"
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    with tmp.open("wb") as f:
        f.write(content)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)  # atomic on the same filesystem
    return path
