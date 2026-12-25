"""RGB measurements, spatial frequencies and connected shape geometry."""

import base64
from io import BytesIO

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageOps


# --- Scene input ----------------------------------------------------------
def calibration():
    """Known geometry for exploring threshold and size controls without a file."""
    image = Image.new("RGB", (840, 540), "#132337")
    draw = ImageDraw.Draw(image)
    draw.ellipse((65, 60, 365, 360), fill="#18cecb")
    draw.ellipse((135, 130, 295, 290), fill="#132337")
    draw.polygon([(485, 55), (650, 325), (320, 325 + 65)], fill="#ffc05a")
    draw.rounded_rectangle((665, 85, 775, 450), radius=28, fill="#ae91fc")
    for i in range(14):
        draw.rectangle((70 + i * 40, 430, 84 + i * 40, 480), fill="#ebf4fd")
    return image


def decode(data):
    if data is None:
        return calibration()
    try:
        with Image.open(BytesIO(data), formats=["PNG", "JPEG", "WEBP", "BMP"]) as image:
            if image.width * image.height > 12_000_000 or max(image.size) > 12000:
                raise ValueError(
                    "Use an image up to 12 megapixels and 12000 pixels per side."
                )
            image = ImageOps.exif_transpose(image).convert("RGBA")
            background = Image.new("RGBA", image.size, "white")
            return Image.alpha_composite(background, image).convert("RGB")
    except (OSError, Image.DecompressionBombError, SyntaxError):
        raise ValueError("Cannot decode image. Try PNG, JPEG, BMP or WebP.") from None


def preview(rgb):
    """Encode browser previews separately from quantitative measurements."""
    image = Image.fromarray(rgb)
    image.thumbnail((1280, 1280))
    buf = BytesIO()
    image.save(buf, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


# --- Spatial and color measurements --------------------------------------
def spatial_spectrum(gray):
    """Center DC and log-compress for display. Bound FFT memory on large inputs."""
    scale = min(1, 1024 / max(gray.shape))
    if scale < 1:
        h, w = gray.shape
        gray = cv2.resize(
            gray,
            (max(1, round(w * scale)), max(1, round(h * scale))),
            interpolation=cv2.INTER_AREA,
        )
    magnitude = np.log1p(np.abs(np.fft.fftshift(np.fft.fft2(gray))))
    levels = (255 * magnitude / max(1, magnitude.max())).astype(np.uint8)
    return cv2.cvtColor(
        cv2.applyColorMap(levels, cv2.COLORMAP_INFERNO), cv2.COLOR_BGR2RGB
    )


def analyze(data=None, threshold=110, min_area=100, invert=False):
    if not 0 <= threshold <= 255 or not 0 <= min_area <= 12000000:
        raise ValueError("Threshold must be 0–255 and area 0–12000000 pixels.")
    image = decode(data)
    rgb = np.asarray(image)
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    histogram = np.asarray(image.histogram()).reshape(3, 256)
    means = histogram @ np.arange(256) / gray.size
    small = image.copy()
    small.thumbnail((256, 256), Image.Resampling.NEAREST)
    palette = small.quantize(colors=6)
    colors = palette.getpalette()
    swatches = [
        (
            "#{:02x}{:02x}{:02x}".format(*tuple(colors[3 * i : 3 * i + 3])),
            n / (small.width * small.height),
        )
        for n, i in sorted(palette.getcolors(), reverse=True)
    ]

    # External contours describe outer silhouettes. Reject noisy masks before
    # constructing an unbounded Python list of contours.
    mode = cv2.THRESH_BINARY_INV if invert else cv2.THRESH_BINARY
    mask = cv2.threshold(gray, threshold, 255, mode)[1]
    n, labels = cv2.connectedComponents(mask)
    del labels
    if n > 50001:
        raise ValueError(
            "Too many disconnected regions. Adjust the threshold or resize the image."
        )
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    selected = sorted(
        (c for c in contours if cv2.contourArea(c) >= min_area),
        key=cv2.contourArea,
        reverse=True,
    )
    overlay = cv2.convertScaleAbs(rgb, alpha=0.55)
    cv2.drawContours(
        overlay, selected, -1, (52, 255, 198), max(1, max(gray.shape) // 450)
    )
    shapes = []
    for c in selected[:200]:
        perimeter = cv2.arcLength(c, True)
        vertices = len(cv2.approxPolyDP(c, 0.02 * perimeter, True))
        area = cv2.contourArea(c)
        circularity = 4 * np.pi * area / perimeter**2 if perimeter else 0
        label = {3: "Triangle", 4: "Quadrilateral"}.get(
            vertices, "Round" if circularity > 0.8 else "Other"
        )
        shapes.append(
            {
                "label": label,
                "area": area,
                "perimeter": perimeter,
                "box": cv2.boundingRect(c),
            }
        )
    return {
        "width": image.width,
        "height": image.height,
        "mean": means.tolist(),
        "palette": swatches,
        "histogram": histogram.tolist(),
        "count": len(selected),
        "shapes": shapes,
        "views": {
            "source": preview(rgb),
            "contours": preview(overlay),
            "mask": preview(mask),
            "spectrum": preview(spatial_spectrum(gray)),
        },
    }
