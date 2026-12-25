# AScience implementation report

## Architecture

AScience runs as a single local FastAPI service. The three Python engines are independent of the HTTP layer. Each accepts parameters and, where applicable, bytes, so a notebook can call the same functions as the GUI.

| Component | Responsibility |
| --- | --- |
| [pyproject.toml](pyproject.toml) | Python package, scientific libraries, web assets, test and browser extras |
| [dsp.py](src/ascience/dsp.py) | Acquisition, filtering, FFT, measurements and trace reduction |
| [optimization.py](src/ascience/optimization.py) | Expression parser, bounded solvers and polynomial regression |
| [vision.py](src/ascience/vision.py) | Image decoding, colors, frequency view, segmentation and geometry |
| [api.py](src/ascience/api.py) | Multipart input, errors, computation limits, static files and health check |
| [web/](src/ascience/web/) | HTML panels, CSS, icons, mode state in app.js, result views in results.js and Canvas drawing in plots.js |
| [tests/](tests/) | Independent engine tests and HTTP contracts |
| [scripts/browser_check.py](scripts/browser_check.py) | Live browser workflows, responsive checks and screenshot capture |

The Altium-inspired layout keeps a mode strip, collapsible property panel, measurement row, expandable plots and persistent status bar. The design uses original icons and browser-native controls. Each tab remembers its current inputs and last completed analysis. A version counter discards responses when settings change mid-request. The browser sends parameters and optional files to the selected endpoint and draws the returned numeric arrays and images.

## HTTP interface

Use GET for `/api/health` and POST with form fields for the routes below. The optional file field is named `file`. Omitting it in DSP or vision runs a deterministic example through the same analysis path.

| Route | Parameters | Key outputs |
| --- | --- | --- |
| `/api/dsp` | file, rate, tone, harmonic (second tone in Hz), noise, kind, cutoff, window | Time traces in seconds, frequency traces in Hz, peak bin, RMS, absolute peak and duration |
| `/api/optimization` | formula, dimensions, lower, upper, x0, y0, method, goal | Domain samples, objective values, recorded steps, solution, evaluations and termination status |
| `/api/fit` | required CSV file, degree | Measurements, fitted curve, ascending polynomial coefficients and RMSE |
| `/api/vision` | file, threshold, min_area, invert | Dimensions, histogram, palette, channel means, shapes and PNG previews |

Expected validation failures return HTTP 422 and a readable `detail` string. Two computations per process can run concurrently in worker threads. Additional simultaneous work returns 503. The 16 MiB check applies to each analyzed file after multipart parsing. For public hosting, apply request limits before parsing, add authentication, and isolate expensive jobs. No public deployment or persistent project storage is configured.

## Algorithms and interpretation

### Signals

SoundFile averages channels to mono. Opposing stereo phases can cancel. CSV values retain their supplied units. The generator combines two sinusoids with amplitudes 1 and 0.42 and seeded Gaussian noise. SciPy designs a fourth-order Butterworth low-pass or high-pass filter as second-order sections. Forward and reverse filtering removes phase delay and squares the magnitude response. Record boundaries can show transients. Bypass is available.

The single-sided real FFT uses a periodic Hann, Hamming or rectangular window. Dividing by the sum of window weights corrects coherent gain. Positive-frequency magnitudes are doubled except for the even-length Nyquist bin. DC is included in the peak search. The displayed dB scale uses 20 log10 of amplitude relative to one input unit with a 100 dB viewing range. Peak frequency is a bin center, with spacing equal to sample rate divided by sample count. Full arrays feed the measurements. For long traces, the response keeps the extremes of successive buckets plus endpoints, about 6,000 points per trace. Zoom cannot restore discarded samples.

### Optimization

The parser reads a Python expression syntax tree and translates whitelisted nodes into numeric operations. It never executes user code. The accepted language includes real numbers, x, optional y, pi, e, arithmetic, powers, sin, cos, tan, sqrt, log, exp and abs. Attribute access, indexing, arbitrary calls and keyword arguments are rejected. Expressions are limited to 240 characters and 100 syntax nodes. Undefined or excessive values stop the run with an error.

For one or two variables the solver uses shared box bounds. L-BFGS-B uses numerical gradients, Powell uses direction searches and seeded differential evolution explores a population. Maximization negates the objective internally. Values are displayed with the original sign. A 501-point curve or 121 × 121 grid supports visualization. The contour colors interpolate the grid. Hover reports nearby grid samples. The solver evaluates the expression directly. Convergence does not certify a global optimum. Discontinuous or poorly scaled functions require care.

CSV fitting uses least squares in a scaled polynomial basis and converts coefficients to ordinary powers of x. The curve and RMSE use the scaled model. Rank-deficient fits are rejected. The optimizer currently covers box-constrained scalar problems and polynomial regression. It does not solve arbitrary mixed-integer, multi-objective or general nonlinear constraint systems.

### Images

Pillow applies EXIF orientation and composites transparency on white. Means and 256-bin RGB histograms use the decoded RGB pixels. A nearest-neighbor thumbnail up to 256 pixels per side provides an approximate six-color palette. The spectrum uses grayscale, optional area reduction to a 1,024-pixel longest side, centered 2D FFT, log magnitude and an Inferno display mapping. This is a visual representation of spatial frequency. Preview colors are not quantitative Fourier coefficients.

OpenCV thresholds grayscale for bright or dark foreground. External contours are filtered by polygon area. Holes do not subtract from outer area. Simplified vertex counts and circularity provide approximate labels. Perimeter and bounding boxes are in pixels. The list shows up to 200 largest qualifying contours and the overlay includes all qualifying outlines. Masks over 50,000 components are rejected. Hover samples displayed colors on scaled previews, which can differ from original pixel values.

## Validation

Tested on Linux with Python 3.12.14. The engines were built and checked separately in DSP, optimization, vision order before HTTP integration. The original vision run had seven checks. A palette regression brought the final count to eight.

| Final check | Observed result |
| --- | --- |
| `pytest tests/test_dsp.py` | 9 passed |
| `pytest tests/test_optimization.py` | 18 passed |
| `pytest tests/test_vision.py` | 8 passed |
| HTTP integration | 12 passed |
| `pytest` | 47 passed, no skips or failures |
| Ruff and pip dependency checks | Passed |
| Built wheel, imported outside the checkout | HTML, JS, CSS, font and 80 Hz DSP result verified |
| Uvicorn startup and health | Startup complete, online |
| Chromium with Playwright | Passed all three modes, import, export, invalid input recovery, chart controls and layout checks at 390, 900 and 1280 px widths |

The browser test imports an 8 kHz WAV and verifies its 440 Hz peak, fits a quadratic with RMSE below 1e-9, measures a generated rectangle and switches between image views. It also checks that the exported JSON carries the uploaded sample rate. Screenshots in [docs](docs/) show the default examples. Browser validation covered Chromium only. Large workloads, other operating systems and assistive technologies have not been systematically benchmarked or tested.

## Next improvements

1. Add a full-resolution range endpoint and spectrograms for long recordings.
2. Add independent variable bounds, explicit constraints and higher-dimensional solvers with selectable 2D slices.
3. Add region-of-interest measurements, contour hierarchies, calibrated units and raw spatial-frequency exports.
4. Add saved workspaces, cancellable jobs, keyboard plot navigation and cross-browser accessibility tests.
