# AScience

A Python workbench for signal analysis, numerical optimization and image measurements. Choose a tab to run a built-in example, then change its parameters or import your own file. FastAPI serves both the calculations and the browser interface.

![AScience showing input and filtered waveforms and spectra](docs/dsp.png)

## Run locally

Use Python 3.11 or newer. From the repository root on Linux or macOS, run

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -e '.[test]'
python -m uvicorn ascience.api:app --host 127.0.0.1 --port 3000 --reload
```

On Windows PowerShell, create the environment with `py -m venv .venv` and activate it with `.\.venv\Scripts\Activate.ps1`. Then use the same install and server commands.

Open [the workbench](http://127.0.0.1:3000/) in a modern browser. [API docs](http://127.0.0.1:3000/docs) and [health](http://127.0.0.1:3000/api/health) are available on the same server. The workbench requires no Node.js build, API key or database. If your platform lacks a bundled libsndfile wheel, install libsndfile using its system package manager.

## First experiments

- **Signals & DSP** starts with noisy 80 Hz and 340 Hz tones. Compare the orange input with the blue output of a 180 Hz low-pass filter. Switch to high-pass, click **Run analysis**, and check which frequency dominates. Import WAV, FLAC, OGG or a headerless single-column CSV. Set the sample rate for CSV. Audio uses its embedded rate. Supply 32 to 2,000,000 samples per channel, up to 8 audio channels.
- **Optimization** starts with a bowl whose minimum is at (2, −1). Try `sin(x)*cos(y)` with differential evolution or switch to one variable and maximize `cos(x)`. Use explicit multiplication and radians. Functions must be finite across the sampled domain and solver evaluations. Import [fit.csv](examples/fit.csv), select degree 2 and run to recover the curve y = x². Fitting accepts 1–5 degree polynomials and up to 10,000 headerless x,y rows.
- **Image processing** starts with a calibration target. Choose **Contours** and click a shape to highlight its bounding box. Compare **Mask** and **2D FFT**. Import PNG, JPEG, BMP or WebP up to 12 megapixels and 12,000 pixels per side. Adjust the threshold and choose bright or dark foreground to separate objects.

| Optimization | Image processing |
| --- | --- |
| ![Objective contours with search path](docs/optimization.png) | ![Calibration target, histograms and measurements](docs/vision.png) |

## Working with results

Scroll over a plot to zoom, drag to pan, and hover to read values. Use **Fit all** for the complete domain. Double-click restores the initial view. Click a legend entry to toggle a trace. Press Escape to leave an expanded plot. On small screens, tap a parameter group to open it.

**Import file** runs the current tool immediately. Files are sent to the server for processing. The application does not save uploads to a project library. The analysis limit is 16 MiB per file. Keep the server private for sensitive data.

**Export** downloads JSON with the last computed settings and results. The status bar flags outdated results, rejected inputs and solver warnings. Editing parameters requires another run. Refreshing clears the browser session's work. Long traces are reduced for display and export. Image exports include previews and measured data. Preserve your source files.

## Verify

```sh
pytest tests/test_dsp.py
pytest tests/test_optimization.py
pytest tests/test_vision.py
pytest
ruff check src tests scripts
ruff format --check src tests scripts
```

For an end-to-end check, leave the server running and use a second activated terminal.

```sh
python -m pip install -e '.[browser]'
python -m playwright install chromium  # optional if chromium is on PATH
python scripts/browser_check.py
```

Add `--screenshots` to regenerate the three images in `docs/`. See [REPORT.md](REPORT.md) for algorithms, limitations, validation and next steps.

The bundled Inter font is distributed under the [SIL Open Font License](src/ascience/web/Inter-LICENSE.txt).
