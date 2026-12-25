"""End-to-end checks against a running workbench using real upload files."""

import argparse
import json
from pathlib import Path
from shutil import which

import numpy as np
import soundfile as sf
from PIL import Image, ImageDraw
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


# --- Browser actions -------------------------------------------------------
def check(page, url, folder, screenshots):
    status = page.locator("#status")

    def done():
        expect(status).to_contain_text("Analysis complete")
        expect(page.locator("canvas").first).to_be_visible()

    def capture(name):
        if screenshots:
            page.mouse.move(0, 0)
            page.wait_for_timeout(450)
            page.screenshot(path=ROOT / "docs" / (name + ".png"))

    def submit():
        page.locator("#run").click()
        done()

    def upload(path):
        page.locator("#upload").set_input_files(path)
        done()

    def field(name):
        return page.locator(f'[name="{name}"]')

    # Signals, instrument controls and JSON export.
    page.goto(url)
    done()
    expect(page.locator(".metric b").first).to_have_text("80")
    capture("dsp")
    page.locator('button[title="Zoom in"]').first.click()
    page.locator('button[title="Fit all"]').first.click()
    page.locator('button[title="Expand or restore"]').first.click()
    expect(page.locator(".expanded")).to_have_count(1)
    page.keyboard.press("Escape")
    page.locator("canvas").first.hover()
    expect(page.locator(".tip").first).to_contain_text("Filtered")
    page.get_by_label("Spectrum units").select_option("linear")
    field("cutoff").fill("3000")
    page.locator("#run").click()
    expect(status).to_contain_text("Cutoff")
    field("kind").select_option("none")
    audio = folder / "tone.wav"
    sf.write(audio, np.sin(2 * np.pi * 440 * np.arange(8000) / 8000), 8000)
    upload(audio)
    expect(page.locator(".metric b").first).to_have_text("440")
    with page.expect_download() as download:
        page.locator("#export").click()
    assert json.loads(download.value.path().read_text())["result"]["rate"] == 8000

    # Two variables, restricted syntax, one variable and a polynomial fit.
    page.locator("[data-key=optimization]").click()
    done()
    expect(page.locator(".metric b").nth(1)).to_have_text("2")
    capture("optimization")
    field("source").select_option("1")
    field("formula").fill("x.real")
    page.locator("#run").click()
    expect(status).to_contain_text("supported math")
    field("formula").fill("(x-3)^2")
    submit()
    expect(page.locator(".metric b").nth(1)).to_have_text("3")
    upload(ROOT / "examples/fit.csv")
    field("degree").select_option("2")
    submit()
    assert float(page.locator(".metric b").nth(2).inner_text()) < 1e-9

    # Known silhouette, linked table, mask and Fourier view.
    page.locator("[data-key=vision]").click()
    done()
    expect(page.locator(".shape")).to_have_count(17)
    capture("vision")
    image = Image.new("RGB", (170, 100))
    ImageDraw.Draw(image).rectangle([20, 20, 60, 60], fill="white")
    image.save(folder / "shape.png")
    upload(folder / "shape.png")
    expect(page.locator(".shape")).to_have_count(1)
    page.locator(".shape").click()
    expect(page.get_by_label("Image view", exact=True)).to_have_value("contours")
    for view in ("mask", "spectrum", "source"):
        page.get_by_label("Image view", exact=True).select_option(view)
        page.wait_for_timeout(150)
        page.locator("canvas").first.hover()
        expect(page.locator(".tip").first).to_contain_text("RGB")

    # Reset the examples to check both charts in every mode.
    for mode in ("vision", "optimization", "dsp"):
        page.locator(f"[data-key={mode}]").click()
        page.locator("#reset").click()
        done()

    # Test responsive layout in all modes.
    for width in (390, 900, 1280):
        page.set_viewport_size({"width": width, "height": 800})
        for mode in ("vision", "optimization", "dsp"):
            page.locator(f"[data-key={mode}]").click()
            done()
            assert page.locator("body").evaluate("(e)=>e.scrollWidth<=innerWidth")
            assert page.locator(".charthead").evaluate_all(
                "els=>els.every(e=>e.scrollWidth<=e.clientWidth+1)"
            ), (width, mode)


# --- Runner ---------------------------------------------------------------
if __name__ == "__main__":
    from tempfile import TemporaryDirectory

    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:3000")
    parser.add_argument("--screenshots", action="store_true")
    args = parser.parse_args()
    with TemporaryDirectory() as temp, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which("chromium"))
        page = browser.new_page(viewport={"width": 1350, "height": 880})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        check(page, args.url, Path(temp), args.screenshots)
        browser.close()
        assert not errors, errors
        print(
            "PASS: DSP, optimization, image analysis, file uploads, export and responsive layout"
        )
