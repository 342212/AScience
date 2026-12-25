"""HTTP contracts for the workbench."""

import pytest
from httpx import ASGITransport, AsyncClient

from ascience.api import app

pytestmark = pytest.mark.anyio


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def client():
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as session:
        yield session


async def test_workbench(client):
    assert "AScience" in (await client.get("/")).text
    assert (await client.get("/api/health")).json()["status"] == "online"


@pytest.mark.parametrize(
    "route,field",
    [("vision", "views"), ("optimization", "solution"), ("dsp", "spectrum")],
)
async def test_engines(client, route, field):
    response = await client.post("/api/" + route)
    assert response.status_code == 200
    assert field in response.json()


async def test_fit(client):
    result = await client.post("/api/fit", files={"file": ("line.csv", b"1,2\n2,4")})
    assert result.json()["coefficients"] == pytest.approx([0, 2])


@pytest.mark.parametrize(
    "path,params",
    [
        ("dsp", {"data": {"tone": "bad"}}),
        ("dsp", {"data": {"cutoff": 3000}}),
        ("optimization", {"data": {"formula": "x.__class__"}}),
        ("fit", {}),
        ("vision", {"files": {"file": ("test.png", b"not an image")}}),
    ],
)
async def test_bad_input(client, path, params):
    response = await client.post("/api/" + path, **params)
    assert response.status_code == 422
    assert isinstance(response.json()["detail"], str)


async def test_signal_csv(client):
    response = await client.post(
        "/api/dsp",
        data={"kind": "none", "rate": "64"},
        files={"file": ("dc.csv", b"3\n" * 64)},
    )
    assert response.json()["rms"] == 3


async def test_empty_upload(client):
    response = await client.post("/api/vision", files={"file": ("empty.png", b"")})
    assert response.status_code == 422
    assert "empty" in response.json()["detail"]
