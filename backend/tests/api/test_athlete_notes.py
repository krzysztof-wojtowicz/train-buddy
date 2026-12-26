from datetime import datetime

from fastapi.testclient import TestClient

URL = "/api/athlete-notes"


def test_save_and_read(client: TestClient) -> None:
    """spec: athlete-notes / Notes text / Save and read"""
    saved = client.put(URL, json={"text": "Max 8 h a week"})
    assert saved.status_code == 200
    body = client.get(URL).json()
    assert body == saved.json() and body["text"] == "Max 8 h a week"
    assert datetime.fromisoformat(body["updated_at"]).tzinfo


def test_never_saved(client: TestClient) -> None:
    """spec: athlete-notes / Notes text / Never saved"""
    assert client.get(URL).json() == {"text": "", "updated_at": None}


def test_too_long(client: TestClient) -> None:
    """spec: athlete-notes / Notes text / Too long"""
    assert client.put(URL, json={"text": "x" * 4000}).status_code == 200
    assert client.put(URL, json={"text": "y" * 4001}).status_code == 422
    assert client.get(URL).json()["text"] == "x" * 4000


def test_saving_replaces_the_text_and_may_empty_it(client: TestClient) -> None:
    """spec: athlete-notes / Notes text (saving replaces the whole text, empty allowed)"""
    client.put(URL, json={"text": "old"})
    assert client.put(URL, json={"text": ""}).json()["text"] == ""
    assert client.get(URL).json()["updated_at"]
    assert client.put(URL, json={}).status_code == 422


def test_text_is_kept_as_typed_and_counted_in_characters(client: TestClient) -> None:
    """spec: athlete-notes / Notes text / Save and read (unicode, line breaks, outer spaces)"""
    for notes in ("  Za\u017c\u00f3\u0142\u0107\n- padel \U0001f3be\n\n", "\U0001f3be" * 4000):
        assert client.put(URL, json={"text": notes}).status_code == 200
        assert client.get(URL).json()["text"] == notes
    assert client.put(URL, json={"text": None}).status_code == 422
