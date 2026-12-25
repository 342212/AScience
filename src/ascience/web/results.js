import { plot, fmt, clearPlots } from "./plots.js";
import { icon } from "./icons.js";

const blue = "#2164f3",
  orange = "#ee8b21",
  teal = "#00a58f";
const workspace = document.querySelector("#workspace");

function metrics(items) {
  document.querySelector("#metrics").innerHTML = items
    .map(
      ([symbol, label, value, unit = ""]) =>
        `<div class="metric">${icon(symbol)}<div><small>${label}</small><b>${value}</b> <em>${unit}</em></div></div>`,
    )
    .join("");
}
function panel(parent, title, body) {
  parent.insertAdjacentHTML(
    "beforeend",
    `<section class="card"><div class="charthead">${icon("layers")}<h2>${title}</h2></div><div class="info">${body}</div></section>`,
  );
}
const row = (key, value) => `<div class="line">${key}<b>${value}</b></div>`;
const choice = (label, choices) =>
  `<select aria-label="${label}">${Object.entries(choices)
    .map(([key, val]) => `<option value="${key}">${val}</option>`)
    .join("")}</select>`;
function stack() {
  const side = document.createElement("div");
  side.className = "stack";
  workspace.append(side);
  return side;
}
function bounds(points) {
  const values = points.map((p) => p[1]);
  const lo = Math.min(...values),
    hi = Math.max(...values),
    margin = (hi - lo) * 0.1 || Math.abs(hi) * 0.1 || 1;
  return [lo - margin, hi + margin];
}

function signals(r, p) {
  metrics([
    ["fft", "Peak frequency", fmt(r.dominant), "Hz"],
    ["wave", "RMS amplitude", fmt(r.rms)],
    ["peak", "Peak amplitude", fmt(r.peak)],
    ["clock", "Duration", fmt(r.duration), "s"],
  ]);
  function traces(raw, output) {
    return p.kind === "none"
      ? [{ name: "Input", color: blue, points: raw }]
      : [
          { name: "Input", color: orange, points: raw, width: 1.5 },
          { name: "Filtered", color: blue, points: output, width: 2 },
        ];
  }
  const ms = (points) => points.map(([x, y]) => [x * 1000, y]);
  const magnitude = Math.max(...r.raw.map((p) => Math.abs(p[1])), r.peak) || 1;
  const duration = r.duration * 1000;
  plot(workspace, {
    title: "Time domain",
    symbol: "wave",
    xlabel: "Time (ms)",
    unit: " ms",
    ylabel: "Amplitude",
    x: [0, duration],
    initial: [0, p.file ? duration : Math.min(duration, 100)],
    y: [-1.12 * magnitude, 1.12 * magnitude],
    series: traces(ms(r.raw), ms(r.output)),
  });
  const freq = {
    title: "Frequency spectrum",
    symbol: "fft",
    xlabel: "Frequency (Hz)",
    unit: " Hz",
    x: [0, r.rate / 2],
    initial: [
      0,
      p.file
        ? r.rate / 2
        : Math.min(r.rate / 2, Math.max(500, Number(p.harmonic) * 1.4, Number(p.tone) * 1.4)),
    ],
    selector: choice("Spectrum units", { db: "dB", linear: "Linear" }),
    onselect(unit) {
      const top = Math.max(...r.original.map((p) => p[1]), ...r.spectrum.map((p) => p[1])) || 1;
      const db = unit === "db",
        ceiling = Math.ceil(2 * Math.log10(top)) * 10 + 5;
      const convert = (points) =>
        points.map(([x, y]) => [x, db ? Math.max(ceiling - 100, 20 * Math.log10(y)) : y]);
      this.y = db ? [ceiling - 100, ceiling] : [0, top * 1.1];
      this.ylabel = db ? "Magnitude (dB)" : "Amplitude";
      this.series = traces(convert(r.original), convert(r.spectrum));
      this.series.at(-1).fill = true;
    },
  };
  freq.onselect("db");
  plot(workspace, freq);
}

function optimization(r) {
  if (r.curve) {
    metrics([
      ["fft", "Data points", r.points.length],
      ["wave", "Degree", r.coefficients.length - 1],
      ["optimize", "RMSE", fmt(r.rmse)],
      ["peak", "Intercept", fmt(r.coefficients[0])],
    ]);
    const points = r.points.slice().sort((a, b) => a[0] - b[0]);
    plot(workspace, {
      title: "Polynomial fit",
      symbol: "optimize",
      x: [points[0][0], points.at(-1)[0]],
      y: bounds([...points, ...r.curve]),
      xlabel: "x",
      ylabel: "y",
      series: [
        { name: "Data", color: orange, points, scatter: true },
        { name: "Fit", color: blue, points: r.curve },
      ],
    });
    panel(
      workspace,
      "Polynomial coefficients",
      r.coefficients.map((v, i) => row("x^" + i, fmt(v))).join(""),
    );
    return;
  }
  const two = r.solution.length === 2;
  metrics([
    ["optimize", "Objective", fmt(r.value)],
    ["peak", "Solution x", fmt(r.solution[0])],
    ["wave", two ? "Solution y" : "Search steps", two ? fmt(r.solution[1]) : r.path.length - 1],
    ["fft", "Evaluations", r.evaluations],
  ]);
  const x = [r.axis[0], r.axis.at(-1)];
  const route = {
    name: "Path",
    color: two ? "#ffffff" : orange,
    outline: "#d9621c",
    markers: true,
    width: 2.5,
    points: two ? r.path : r.path.map(([u], i) => [u, r.history[i]]),
  };
  if (two) {
    plot(workspace, {
      title: "Objective contours",
      symbol: "layers",
      x,
      y: x,
      heat: r,
      xlabel: "x",
      ylabel: "y",
      series: [
        { ...route, color: "#ff8835", outline: "white" },
        { name: "Result", points: [r.solution], color: "#17263d", outline: "white", markers: true },
      ],
    });
  } else {
    const points = r.axis.map((u, i) => [u, r.values[i]]);
    plot(workspace, {
      title: "Objective",
      symbol: "optimize",
      x,
      y: bounds([...points, ...route.points]),
      xlabel: "x",
      ylabel: "f(x)",
      series: [{ name: "Function", color: blue, points }, route],
    });
  }
  const side = stack();
  const history = r.history.map((v, i) => [i, v]);
  plot(side, {
    title: "Convergence",
    symbol: "optimize",
    x: [0, history.length - 1],
    y: bounds(history),
    xlabel: "Recorded step",
    ylabel: "Objective",
    series: [{ name: "Value", color: teal, points: history, markers: true }],
  });
  panel(
    side,
    "Search details",
    row("Solver", r.success ? "Converged" : "Check result") +
      (two
        ? row(
            "Map range",
            fmt(Math.min(...r.values.flat())) + " to " + fmt(Math.max(...r.values.flat())),
          ) + '<div class="scale"></div>'
        : "") +
      r.path
        .map((point, i) => row("Step " + i + " · " + point.map(fmt).join(", "), fmt(r.history[i])))
        .join(""),
  );
}

let view = "source";
function vision(r) {
  metrics([
    ["image", "Width", r.width, "px"],
    ["image", "Height", r.height, "px"],
    ["layers", "Shapes", r.count],
    ["fft", "Pixels", (r.width * r.height).toLocaleString("en-US")],
  ]);
  const viewer = plot(workspace, {
    view,
    onview: (key) => (view = key),
    title: "Image viewer",
    symbol: "image",
    images: r.views,
    x: [0, r.width],
    y: [0, r.height],
    selector: choice("Image view", {
      source: "Original",
      contours: "Contours",
      mask: "Mask",
      spectrum: "2D FFT",
    }),
  });
  const side = stack();
  plot(side, {
    title: "RGB",
    symbol: "fft",
    xlabel: "Intensity",
    ylabel: "Pixels",
    x: [0, 255],
    y: [0, Math.max(...r.histogram.flat()) * 1.1],
    series: r.histogram.map((bins, i) => ({
      name: "RGB"[i],
      color: ["#ee534d", "#08ac78", blue][i],
      points: bins.map((v, j) => [j, v]),
    })),
  });
  panel(
    side,
    "Colors & shapes",
    `<div class="swatches">${r.palette.map(([hex, f]) => `<i title="${hex} · ${(f * 100).toFixed(1)}%" style="background:${hex}"></i>`).join("")}</div>` +
      row("Mean RGB", r.mean.map((v) => v.toFixed(1)).join(" / ")) +
      row("External contours", r.count > 200 ? "Largest 200" : "Area · Perimeter") +
      r.shapes
        .map(
          (s, i) =>
            `<button class="shape" title="Show bounding box">${i + 1}. ${s.label}<span>${fmt(s.area)} px² · ${fmt(s.perimeter)} px</span></button>`,
        )
        .join(""),
  );
  side.querySelectorAll(".shape").forEach(
    (button, i) =>
      (button.onclick = () => {
        const active = button.classList.contains("chosen");
        side.querySelector(".chosen")?.classList.remove("chosen");
        if (!active) button.classList.add("chosen");
        viewer.highlight(active ? null : r.shapes[i].box);
      }),
  );
}

export function render(mode, r, p) {
  clearPlots();
  workspace.replaceChildren();
  document.querySelector("#metrics").replaceChildren();
  workspace.classList.toggle("split", mode !== "dsp");
  if (r) ({ dsp: signals, optimization, vision })[mode](r, p);
}
