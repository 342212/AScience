"""Numerical checks and acquisition boundaries."""

from io import BytesIO

import numpy as np
import pytest
import soundfile as sf

from ascience.dsp import analyze, spectrum, trace


def test_generator_and_lowpass():
    r = analyze(noise=0)
    assert r["dominant"] == 80
    assert r["original"][340][1] == pytest.approx(0.42)
    assert r["spectrum"][340][1] < 0.005
    assert r["rms"] == pytest.approx(2**-0.5, abs=0.01)


def test_highpass():
    assert analyze(kind="highpass")["dominant"] == 340


def test_stereo_wav_rate():
    buf = BytesIO()
    t = np.arange(8000) / 8000
    sf.write(
        buf, np.stack([np.sin(2 * np.pi * 440 * t), t * 0], axis=1), 8000, format="WAV"
    )
    r = analyze(buf.getvalue(), "test.wav", kind="none")
    assert (r["rate"], r["dominant"]) == (8000, 440)
    assert r["peak"] == pytest.approx(0.5, abs=0.001)


def test_csv_and_nyquist():
    assert analyze(b"2\n" * 64, "data.csv", kind="none")["rms"] == 2
    _, y = spectrum((-1.0) ** np.arange(64), 64, "boxcar")
    assert y[-1] == pytest.approx(1)


def test_spike_preserved():
    y = np.zeros(10001)
    y[10000] = 3
    assert [10000, 3] in trace(np.arange(len(y)), y)


@pytest.mark.parametrize(
    "args",
    [
        {"cutoff": 2048},
        {"data": b"x"},
        {"data": b"nan\n" * 32, "filename": "a.csv"},
        {"data": b"1,2\n" * 40, "filename": "a.csv"},
    ],
)
def test_invalid(args):
    with pytest.raises(ValueError):
        analyze(**args)
