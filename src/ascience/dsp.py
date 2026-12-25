"""Sample acquisition, zero-phase filters and amplitude spectra."""

from io import BytesIO

import numpy as np
import soundfile as sf
from scipy import signal

MAX_SAMPLES = 2_000_000


# --- Acquisition ----------------------------------------------------------
def acquire(data, filename, rate, tone, harmonic, noise):
    """Read a column of samples or mix audio channels down to mono."""
    if data is None:
        if not (0 < tone < rate / 2 and 0 < harmonic < rate / 2 and 0 <= noise <= 1):
            raise ValueError(
                "Set both tones between zero and half the sample rate, and noise to 0–1."
            )
        t = np.arange(rate) / rate
        rng = np.random.default_rng(42)
        samples = (
            np.sin(2 * np.pi * tone * t)
            + 0.42 * np.sin(2 * np.pi * harmonic * t)
            + rng.normal(0, noise, rate)
        )
    elif filename.lower().endswith(".csv"):
        try:
            samples = np.loadtxt(
                BytesIO(data), delimiter=",", ndmin=2, max_rows=MAX_SAMPLES + 1
            )
        except ValueError:
            raise ValueError(
                "Expected a headerless CSV with one numeric sample per row."
            ) from None
        if samples.shape[1] != 1:
            raise ValueError("Use a single column of samples.")
        samples = samples[:, 0]
    else:
        try:
            with sf.SoundFile(BytesIO(data)) as audio:
                if audio.channels > 8 or len(audio) > MAX_SAMPLES:
                    raise ValueError("Audio exceeds 8 channels or 2 million frames.")
                rate = audio.samplerate
                samples = audio.read(always_2d=True).mean(axis=1)
        except sf.SoundFileError:
            raise ValueError("Cannot decode audio. Try WAV, FLAC or OGG.") from None
    if not 32 <= len(samples) <= MAX_SAMPLES or not np.all(np.isfinite(samples)):
        raise ValueError("Supply 32 to 2 million finite samples.")
    if np.max(np.abs(samples)) > 1e12:
        raise ValueError("Scale sample values to ±1e12 or smaller.")
    return samples, rate


# --- Analysis and display sampling ----------------------------------------
def spectrum(samples, rate, window):
    """Coherent-gain corrected single-sided amplitude with distinct DC/Nyquist bins."""
    weights = signal.get_window(window, len(samples))
    amplitude = np.abs(np.fft.rfft(samples * weights)) * (2 / weights.sum())
    amplitude[0] /= 2
    if len(samples) % 2 == 0:
        amplitude[-1] /= 2
    return np.fft.rfftfreq(len(samples), 1 / rate), amplitude


def trace(x, y, limit=6000):
    """Keep both extremes in each display bucket, ordered in time."""
    if len(y) > limit:
        width = int(np.ceil(len(y) / (limit // 2)))
        blocks = np.pad(y, (0, -len(y) % width), mode="edge").reshape(-1, width)
        base = np.arange(len(blocks)) * width
        idx = np.unique(
            np.r_[0, base + blocks.argmin(1), base + blocks.argmax(1), len(y) - 1]
        )
        x, y = x[idx], y[idx]
    return np.column_stack((x, y)).tolist()


def analyze(
    data=None,
    filename="",
    rate=4096,
    tone=80,
    harmonic=340,
    noise=0.08,
    kind="lowpass",
    cutoff=180,
    window="hann",
):
    """Compute statistics on the full record before reducing traces for the browser."""
    if not 32 <= rate <= 384000:
        raise ValueError("Choose a sample rate from 32 to 384000 Hz.")
    if kind not in ("lowpass", "highpass", "none") or window not in (
        "hann",
        "boxcar",
        "hamming",
    ):
        raise ValueError("Unsupported filter or window.")
    raw, rate = acquire(data, filename, rate, tone, harmonic, noise)
    output = raw
    if kind != "none":
        if not rate * 1e-6 <= cutoff < rate / 2:
            raise ValueError(
                f"Cutoff must be at least {rate * 1e-6:g} and below {rate / 2:g} Hz."
            )
        sos = signal.butter(4, cutoff, btype=kind, fs=rate, output="sos")
        output = signal.sosfiltfilt(sos, raw)
    t = np.arange(len(raw)) / rate
    freq, amp = spectrum(output, rate, window)
    return {
        "rate": rate,
        "count": len(raw),
        "duration": len(raw) / rate,
        "rms": float(np.sqrt(np.mean(output**2))),
        "peak": float(np.max(np.abs(output))),
        "dominant": float(freq[amp.argmax()]),
        "raw": trace(t, raw),
        "output": trace(t, output),
        "spectrum": trace(freq, amp),
        "original": trace(freq, spectrum(raw, rate, window)[1]),
    }
