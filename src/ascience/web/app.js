import { icon } from "./icons.js";
import { render } from "./results.js";

const $ = (selector) => document.querySelector(selector);
const form = $("#parameters"),
  upload = $("#upload");
const modes = {
  dsp: {
    label: "Signals & DSP",
    title: "Signal analysis",
    symbol: "signal",
    accept: ".wav,.flac,.ogg,.csv",
    defaults: {
      source: "demo",
      rate: 4096,
      tone: 80,
      harmonic: 340,
      noise: 0.08,
      kind: "lowpass",
      cutoff: 180,
      window: "hann",
    },
  },
  optimization: {
    label: "Optimization",
    title: "Optimization",
    symbol: "optimize",
    accept: ".csv",
    defaults: {
      source: "2",
      formula: "(x-2)^2 + (y+1)^2",
      lower: -5,
      upper: 5,
      x0: -3,
      y0: 3,
      method: "L-BFGS-B",
      goal: "min",
      degree: 1,
    },
  },
  vision: {
    label: "Image processing",
    title: "Image analysis",
    symbol: "image",
    accept: ".jpg,.jpeg,.png,.bmp,.webp",
    defaults: { source: "demo", threshold: 110, min_area: 100, invert: "false" },
  },
};

let mode = "dsp";
const fresh = (key) => ({
  p: { ...modes[key].defaults },
  dirty: true,
  message: "Ready",
  version: 0,
});
const states = Object.fromEntries(Object.keys(modes).map((key) => [key, fresh(key)]));
const current = () => states[mode];
const params = () => current().p;
const escapeHTML = (s) =>
  String(s).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
const group = (label, html) =>
  `<details open><summary>${label}${icon("down")}</summary>${html}</details>`;
const hint = (text) => `<p class="hint">${text}</p>`;
const pair = (a, b) => `<div class="pair">${a + b}</div>`;
function select(name, label, choices) {
  return `<label>${label}<select name="${name}">${Object.entries(choices)
    .map(([k, v]) => `<option value="${k}" ${params()[name] === k ? "selected" : ""}>${v}</option>`)
    .join("")}</select></label>`;
}
function input(name, label, unit = "", step = "any") {
  return `<label>${label}<span class="entry"><input name="${name}" type="${name === "formula" ? "text" : "number"}" step="${step}" value="${escapeHTML(params()[name])}" required>${unit ? `<i>${unit}</i>` : ""}</span></label>`;
}
function slider(name, label, max, step) {
  return `<label>${label}<output>${params()[name]}</output><input type="range" name="${name}" min="0" max="${max}" step="${step}" value="${params()[name]}"></label>`;
}
function fileChoice(message) {
  return (
    `<button type="button" id="pick">${icon("folder")}Choose file</button>` +
    hint(params().file ? escapeHTML(params().file.name) : message)
  );
}

// Only expose parameters relevant to this input and solver.
function parameters() {
  const p = params(),
    file = p.source === "file";
  const closed = [...form.querySelectorAll("details")].map((d) => !d.open);
  if (mode === "dsp") {
    const csv = p.file?.name.toLowerCase().endsWith(".csv");
    form.innerHTML =
      group(
        "Signal source",
        select("source", "Input type", { demo: "Dual-tone generator", file: "Audio or CSV" }) +
          (file ? fileChoice("WAV, FLAC, OGG or single-column CSV") : "") +
          (!file || csv ? input("rate", "Sample rate", "Hz", 1) : "") +
          (file
            ? ""
            : pair(input("tone", "Tone 1", "Hz"), input("harmonic", "Tone 2", "Hz")) +
              slider("noise", "Noise level", 1, 0.01)),
      ) +
      group(
        "Filter settings",
        select("kind", "Filter type", {
          lowpass: "Low-pass",
          highpass: "High-pass",
          none: "No filter",
        }) +
          (p.kind === "none"
            ? ""
            : input("cutoff", "Cutoff frequency", "Hz") +
              hint("4th-order Butterworth · Zero phase")),
      ) +
      group(
        "Spectrum settings",
        select("window", "FFT window", { hann: "Hann", hamming: "Hamming", boxcar: "Rectangular" }),
      );
  } else if (mode === "optimization") {
    form.innerHTML =
      group(
        "Problem",
        select("source", "Task", {
          2: "Two variables",
          1: "One variable",
          file: "Polynomial fit",
        }) +
          (file
            ? fileChoice("Headerless CSV with x,y rows") +
              select("degree", "Degree", {
                1: "1 · Linear",
                2: "2 · Quadratic",
                3: "3 · Cubic",
                4: "4",
                5: "5",
              })
            : input("formula", "Objective function") +
              hint("Use * for multiplication and ^ for powers. See the guide for functions.") +
              select("goal", "Direction", { min: "Minimize", max: "Maximize" })),
      ) +
      (file
        ? ""
        : group(
            "Domain",
            pair(input("lower", "Lower bound"), input("upper", "Upper bound")) +
              pair(input("x0", "Initial x"), p.source === "2" ? input("y0", "Initial y") : ""),
          ) +
          group(
            "Solver",
            select("method", "Algorithm", {
              "L-BFGS-B": "L-BFGS-B",
              Powell: "Powell",
              evolution: "Differential evolution",
            }),
          ));
  } else {
    form.innerHTML =
      group(
        "Image source",
        select("source", "Input type", { demo: "Calibration target", file: "Image file" }) +
          (file ? fileChoice("PNG, JPEG, BMP or WebP") : ""),
      ) +
      group(
        "Segmentation",
        slider("threshold", "Threshold", 255, 1) +
          select("invert", "Foreground", { false: "Bright regions", true: "Dark regions" }) +
          input("min_area", "Minimum contour area", "px²", 1) +
          hint("Select Contours or Mask in the viewer to inspect segmentation."),
      );
  }
  // On small screens give the plot space until the user opens a control group.
  const compact = window.matchMedia("(max-width: 640px)").matches;
  form.querySelectorAll("details").forEach((d, i) => (d.open = !(closed[i] ?? compact)));
  if ($("#pick")) $("#pick").onclick = () => upload.click();
}
function status() {
  const s = current();
  $("#status").classList.toggle("error", !!s.error);
  $("#status").innerHTML = icon(s.error ? "help" : s.dirty || s.busy ? "clock" : "check");
  $("#status").append(s.message);
  $("#filename").innerHTML = icon("file");
  $("#filename").append(
    s.last?.file?.name ||
      {
        dsp: "Dual-tone generator",
        vision: "Calibration target",
        optimization: "Objective function",
      }[mode],
  );
  $("#clock").innerHTML = s.time ? icon("clock") + s.time + " ms" : "";
  $("#export").disabled = !s.result;
  $("#run").disabled = !!s.busy;
  $("#run").innerHTML = icon("play") + (s.busy ? "Calculating…" : "Run analysis");
}
function dirty() {
  const s = current();
  s.version++;
  s.dirty = true;
  s.error = false;
  s.message = s.result ? "Settings changed · Run analysis to update results" : "Ready to analyze";
  status();
}
function fail(text) {
  const s = current();
  s.message = text + (s.result ? " · Showing previous results" : "");
  s.error = true;
  status();
}
form.oninput = (e) => {
  const el = e.target;
  params()[el.name] = el.value;
  if (el.type === "range") el.previousElementSibling.value = el.value;
  dirty();
};
form.onchange = (e) => {
  const p = params();
  if (e.target.name === "source") {
    if (p.source !== "file") delete p.file;
    if (mode === "optimization" && p.source !== "file") {
      if (p.source === "1" && p.formula === modes.optimization.defaults.formula)
        p.formula = "(x-2)^2";
      if (p.source === "2" && p.formula === "(x-2)^2")
        p.formula = modes.optimization.defaults.formula;
    }
  }
  if (["source", "kind"].includes(e.target.name)) parameters();
};
form.addEventListener(
  "invalid",
  (e) => {
    e.target.closest("details").open = true;
    fail(e.target.closest("label").firstChild.textContent + ": " + e.target.validationMessage);
  },
  true,
);
form.onsubmit = (e) => {
  e.preventDefault();
  run();
};

async function run() {
  const key = mode,
    s = current(),
    p = { ...s.p },
    version = s.version;
  if (s.busy) return;
  if (p.source === "file" && !p.file) return fail("Choose an input file first.");
  if (p.file?.size > 16 * 1024 ** 2) return fail("File exceeds the 16 MiB limit.");
  const body = new FormData(form);
  body.delete("source");
  if (p.file) body.set("file", p.file);
  if (key === "optimization" && !p.file) body.set("dimensions", p.source);
  s.busy = true;
  s.error = false;
  s.message = "Analyzing…";
  status();
  const start = performance.now();
  try {
    const endpoint = key === "optimization" && p.file ? "fit" : key;
    const response = await fetch("/api/" + endpoint, { method: "POST", body });
    if (!response.headers.get("content-type")?.includes("application/json"))
      throw Error("Analysis failed. Check the server and input file.");
    const result = await response.json();
    if (!response.ok) throw Error(result.detail);
    if (version !== s.version) return;
    s.result = result;
    s.last = p;
    s.time = Math.round(performance.now() - start);
    s.dirty = false;
    s.error = result.success === false;
    s.message = s.error ? "Solver warning · " + result.message : "Analysis complete";
    if (key === "dsp")
      s.message += ` · ${result.count.toLocaleString("en-US")} samples at ${result.rate} Hz`;
    if (key === mode && s === current()) render(key, result, p);
  } catch (error) {
    if (s.version === version) {
      s.error = true;
      s.message =
        (error instanceof TypeError ? "Cannot reach the analysis server." : error.message) +
        (s.result ? " · Showing previous results" : "");
    }
  } finally {
    s.busy = false;
    if (key === mode && s === current()) status();
  }
}

function activate(key) {
  mode = key;
  const s = current();
  document.querySelectorAll("nav button").forEach((b) => {
    b.classList.toggle("active", b.dataset.key === mode);
    b.setAttribute("aria-pressed", b.dataset.key === mode);
  });
  $("h1").textContent = modes[key].title;
  upload.accept = modes[key].accept;
  form.replaceChildren();
  parameters();
  status();
  render(mode, s.result, s.last);
  if (!s.result && !s.busy && !s.error && s.version === 0) run();
}
for (const [key, m] of Object.entries(modes)) {
  const button = document.createElement("button");
  button.dataset.key = key;
  button.innerHTML = icon(m.symbol) + m.label;
  button.onclick = () => activate(key);
  $("nav").append(button);
}
document
  .querySelectorAll("[data-icon]")
  .forEach((e) => e.insertAdjacentHTML("afterbegin", icon(e.dataset.icon)));
$("#help").onclick = () => $("dialog").showModal();
$("#reset").onclick = () => {
  states[mode] = fresh(mode);
  activate(mode);
};
$("#import").onclick = () => upload.click();
upload.onchange = () => {
  const file = upload.files[0];
  upload.value = "";
  if (!file) return;
  if (current().busy) return fail("Wait for the current analysis to finish before importing.");
  Object.assign(params(), { file, source: "file" });
  dirty();
  parameters();
  form.requestSubmit();
};
$("#export").onclick = () => {
  const { result, last } = current(),
    link = document.createElement("a");
  const payload = { mode, settings: { ...last, file: last.file?.name }, result };
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(payload)], { type: "application/json" }),
  );
  link.download = "ascience-" + mode + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") $(".expanded")?.classList.remove("expanded");
});
async function health() {
  let ok = false;
  try {
    ok = (await (await fetch("/api/health")).json()).status === "online";
  } catch {}
  $("#online").classList.toggle("ok", ok);
  $("#online").textContent = ok ? "Engine online" : "Offline";
}
health();
setInterval(health, 30000);
activate("dsp");
