"""Measure known pixels, spatial periodicity and contour geometry."""

from io import BytesIO

import numpy as np
import pytest
from PIL import Image, ImageDraw

from ascience.vision import analyze, spatial_spectrum


def square():
    image = Image.new("RGB", (64, 64), "black")
    ImageDraw.Draw(image).rectangle((10, 10, 30, 30), fill="red")
    buf = BytesIO()
    image.save(buf, format="PNG")
    return buf.getvalue()


def test_measure():
    r = analyze(square(), threshold=50)
    assert r["count"] == 1
    assert r["shapes"][0] == {
        "label": "Quadrilateral",
        "area": 400,
        "perimeter": 80,
        "box": (10, 10, 21, 21),
    }
    assert r["histogram"][0][255] == 441
    assert r["mean"] == pytest.approx([441 * 255 / 4096, 0, 0])
    assert r["palette"][0][0] == "#000000"


def test_options():
    assert analyze(square(), threshold=80)["count"] == 0
    assert analyze(square(), threshold=80, invert=True)["count"] == 1
    assert analyze(square(), threshold=50, min_area=401)["count"] == 0


def test_periodic_stripes():
    stripes = np.tile([0, 0, 255, 255], (64, 16)).astype(np.uint8)
    spectrum = spatial_spectrum(stripes)
    assert spectrum[32, 16].sum() > spectrum[32, 17].sum()
    assert np.array_equal(spectrum[32, 16], spectrum[32, 48])


def test_calibration():
    result = analyze()
    assert result["count"] > 10
    assert all(v.startswith("data:image/png;base64,") for v in result["views"].values())


@pytest.mark.parametrize(
    "kwargs", [{"data": b"x"}, {"threshold": 256}, {"min_area": -1}]
)
def test_errors(kwargs):
    with pytest.raises(ValueError):
        analyze(**kwargs)


def test_palette_preserves_target_colors():
    colors = dict(analyze()["palette"])
    assert colors["#18cecb"] > 0.1
    assert sum(colors.values()) == pytest.approx(1)
