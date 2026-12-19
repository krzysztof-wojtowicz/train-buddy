from datetime import date
from pathlib import Path

import pytest

from app.db.raw import store_raw


def test_raw_file_stored_under_dated_path(tmp_path: Path) -> None:
    """spec: data-store / Data directory layout / Raw file stored under dated path"""
    p = store_raw(tmp_path, "fit", date(2026, 12, 3), "42", "fit", b"abc")
    assert p == tmp_path / "raw" / "fit" / "2026" / "12" / "42.fit"
    assert p.read_bytes() == b"abc"


def test_reimport_replaces_raw_as_a_whole(tmp_path: Path) -> None:
    """spec: data-store / Raw data is immutable / Re-import replaces raw payload"""
    store_raw(tmp_path, "json", date(2026, 1, 5), "1", "json", b"long original content")
    p = store_raw(tmp_path, "json", date(2026, 1, 5), "1", "json", b"new")
    assert p.read_bytes() == b"new"
    assert [f.name for f in p.parent.iterdir()] == ["1.json"]


@pytest.mark.parametrize("bad", ["../../../x", "a/b", "a\\b", ".hidden", ""])
def test_traversal_components_rejected(tmp_path: Path, bad: str) -> None:
    """spec: data-store / Data directory layout / Raw file stored under dated path"""
    with pytest.raises(ValueError):
        store_raw(tmp_path, "fit", date(2026, 12, 3), bad, "fit", b"x")
    assert not (tmp_path.parent / "x.fit").exists()
