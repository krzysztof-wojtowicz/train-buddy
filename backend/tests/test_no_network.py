import socket

import pytest
from pytest_socket import SocketBlockedError


def test_network_sockets_are_blocked() -> None:
    """Guards the pyproject `--disable-socket` setting (docs/engineering.md#testing-strategy)."""
    with pytest.raises(SocketBlockedError):
        socket.create_connection(("127.0.0.1", 9))


def test_unix_socketpair_allowed() -> None:
    """asyncio and TestClient need unix socketpairs."""
    a, b = socket.socketpair()
    a.close()
    b.close()
