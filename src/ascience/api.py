"""Same-origin workbench API. Synchronous endpoints run on FastAPI worker threads."""

from pathlib import Path
from threading import BoundedSemaphore

from fastapi import FastAPI, Form, HTTPException, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from . import dsp, optimization, vision

app = FastAPI(title="AScience", version="0.1.0")
capacity = BoundedSemaphore(2)


# --- Common input limits and error contract --------------------------------
@app.exception_handler(RequestValidationError)
async def malformed(request, exc):
    problem = exc.errors()[0]
    field = str(problem["loc"][-1]).replace("_", " ")
    return JSONResponse({"detail": f"{field}: {problem['msg']}"}, status_code=422)


@app.exception_handler(ValueError)
async def invalid(request, exc):
    return JSONResponse({"detail": str(exc)}, status_code=422)


def run(engine, file=None, **options):
    """Bound simultaneous computations and read uploads only within the limit."""
    if not capacity.acquire(blocking=False):
        raise HTTPException(503, "Both workers are busy. Retry shortly.")
    try:
        if file is not None:
            limit = 16 * 1024 * 1024
            data = file.file.read(limit + 1)
            if len(data) > limit:
                raise ValueError("Upload a file no larger than 16 MiB.")
            if not data:
                raise ValueError("The file is empty.")
            options["data"] = data
        return engine(**options)
    finally:
        capacity.release()


# --- Analysis routes -------------------------------------------------------
@app.get("/api/health")
def health():
    return {"status": "online"}


@app.post("/api/dsp")
def signals(
    file: UploadFile | None = None,
    rate: int = Form(4096),
    tone: float = Form(80),
    harmonic: float = Form(340),
    noise: float = Form(0.08),
    kind: str = Form("lowpass"),
    cutoff: float = Form(180),
    window: str = Form("hann"),
):
    return run(
        dsp.analyze,
        file,
        filename=file.filename if file else "",
        rate=rate,
        tone=tone,
        harmonic=harmonic,
        noise=noise,
        kind=kind,
        cutoff=cutoff,
        window=window,
    )


@app.post("/api/optimization")
def search(
    formula: str = Form("(x-2)^2 + (y+1)^2"),
    dimensions: int = Form(2),
    lower: float = Form(-5),
    upper: float = Form(5),
    x0: float = Form(-3),
    y0: float = Form(3),
    method: str = Form("L-BFGS-B"),
    goal: str = Form("min"),
):
    return run(
        optimization.solve,
        formula=formula,
        dimensions=dimensions,
        lower=lower,
        upper=upper,
        x0=x0,
        y0=y0,
        method=method,
        goal=goal,
    )


@app.post("/api/fit")
def fit(file: UploadFile, degree: int = Form(1)):
    return run(optimization.fit_data, file, degree=degree)


@app.post("/api/vision")
def images(
    file: UploadFile | None = None,
    threshold: int = Form(110),
    min_area: int = Form(100),
    invert: bool = Form(False),
):
    return run(
        vision.analyze, file, threshold=threshold, min_area=min_area, invert=invert
    )


# Mount last so that /api and /docs take precedence.
app.mount(
    "/",
    StaticFiles(directory=Path(__file__).parent / "web", html=True),
    name="workbench",
)
