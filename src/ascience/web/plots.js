import { icon } from "./icons.js";

export const fmt = (n) => Number(n.toPrecision(5)).toString();
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const span = ([a, b]) => b - a;

// Return the nearest recorded sample without interpolating the measurements.
function nearest(points, x) {
  let l = 0,
    r = points.length - 1;
  while (l < r) {
    const m = (l + r) >> 1;
    if (points[m][0] < x) l = m + 1;
    else r = m;
  }
  return l && x - points[l - 1][0] < points[l][0] - x ? points[l - 1] : points[l];
}

function ticks([a, b], count) {
  const step = (b - a) / count,
    base = 10 ** Math.floor(Math.log10(step));
  const delta = [1, 2, 2.5, 5, 10].find((v) => v * base >= step) * base;
  const values = [];
  for (let i = Math.ceil(a / delta); i <= Math.floor(b / delta) && values.length < 80; i++)
    values.push(i * delta);
  return values;
}

// Interpolate the sampled objective. Dark isolines separate equal value bands.
function field({ values }) {
  const n = values.length - 1,
    flat = values.flat();
  const low = Math.min(...flat),
    high = Math.max(...flat);
  const stops = [
    [31, 39, 97],
    [52, 84, 182],
    [26, 172, 197],
    [112, 219, 164],
    [255, 220, 91],
  ];
  const bitmap = document.createElement("canvas");
  const size = (bitmap.width = bitmap.height = 600);
  const ctx = bitmap.getContext("2d"),
    pixels = ctx.createImageData(size, size);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i * n) / size,
        y = ((size - 1 - j) * n) / size,
        l = Math.floor(x),
        k = Math.floor(y);
      const row = (r) => values[r][l] * (1 - x + l) + values[r][l + 1] * (x - l);
      const z = row(k) * (1 - y + k) + row(k + 1) * (y - k);
      const t = clamp((z - low) / (high - low || 1), 0, 0.999999);
      const s = t * 4,
        a = Math.floor(s),
        offset = (j * size + i) * 4;
      for (let c = 0; c < 3; c++)
        pixels.data[offset + c] =
          (stops[a][c] * (1 - s + a) + stops[a + 1][c] * (s - a)) *
          ((t * 18) % 1 < 0.045 ? 0.74 : 1);
      pixels.data[offset + 3] = 255;
    }
  ctx.putImageData(pixels, 0, 0);
  return bitmap;
}

const actions = { plus: "Zoom in", minus: "Zoom out", fit: "Fit all", expand: "Expand or restore" };
let observers = [];
export function clearPlots() {
  observers.forEach((o) => o.disconnect());
  observers = [];
}

export function plot(parent, options) {
  const { title, symbol, heat, images, selector = "", xlabel = "" } = options;
  let { series = [], ylabel = "" } = options;
  const card = document.createElement("section");
  card.className = "card";
  card.innerHTML = `<div class="charthead">${icon(symbol)}<h2>${title}</h2>${selector}
    <div class="legend">${series.map((s) => `<button aria-pressed="true"><i style="border-color:${s.color}"></i>${s.name}</button>`).join("")}</div>
    <div class="controls">${Object.entries(actions)
      .map(
        ([k, label]) =>
          `<button title="${label}" aria-label="${label}" data-action="${k}">${icon(k)}</button>`,
      )
      .join("")}</div></div>
    <div class="plot"><canvas role="img" aria-label="${title}"></canvas><div class="tip" hidden></div></div>`;
  parent.append(card);
  const canvas = card.querySelector("canvas"),
    ctx = canvas.getContext("2d"),
    tip = card.querySelector(".tip");
  const full = options.x,
    initial = options.initial || full;
  let range = initial,
    yr = options.y,
    W,
    H,
    L,
    T,
    w,
    h,
    drag,
    img,
    frame,
    region;
  const bitmap = heat && field(heat);
  const X = (x) => L + (w * (x - range[0])) / span(range);
  const Y = (y) => T + h - (h * (y - yr[0])) / span(yr);
  const fromX = (x) => range[0] + ((x - L) * span(range)) / w;
  const fromY = (y) => yr[1] - ((y - T) * span(yr)) / h;
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  };
  function showImage(key) {
    img = new Image();
    img.onload = schedule;
    img.src = images[key];
    reset();
  }
  function reset() {
    range = initial;
    yr = options.y;
    schedule();
  }

  // Grid and labels use CSS pixels. The backing canvas tracks display density.
  function draw() {
    tip.hidden = true;
    const ratio = window.devicePixelRatio || 1;
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    if (!W || !H) return;
    canvas.width = W * ratio;
    canvas.height = H * ratio;
    ctx.scale(ratio, ratio);
    L = W < 500 ? 67 : 73;
    T = 18;
    w = W - L - 28;
    h = H - T - 49;
    if (images) {
      if (!img.naturalWidth) return;
      const scale = Math.min((W - 32) / span(full), (H - 32) / span(options.y));
      w = scale * span(full);
      h = scale * span(options.y);
      L = (W - w) / 2;
      T = (H - h) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(L, T, w, h);
      ctx.clip();
      ctx.drawImage(img, X(0), Y(options.y[1]), X(full[1]) - X(0), Y(0) - Y(options.y[1]));
      if (region && card.querySelector("select").value === "contours") {
        const [left, top, width, height] = region;
        ctx.strokeStyle = "#ff5833";
        ctx.lineWidth = 3;
        ctx.strokeRect(
          X(left),
          Y(options.y[1] - top),
          (w * width) / span(range),
          (h * height) / span(yr),
        );
      }
      ctx.restore();
      return;
    }
    ctx.font = "11px Inter, sans-serif";
    ctx.fillStyle = "#62738a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const line = (x, y, x2, y2, stroke = "#e7ecf3") => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    for (const x of ticks(range, Math.max(2, w / 70))) {
      line(X(x), T, X(x), T + h);
      ctx.fillText(fmt(x), X(x), T + h + 15);
    }
    for (const y of ticks(yr, Math.max(2, h / 28))) {
      line(L, Y(y), L + w, Y(y), y === 0 ? "#c3cede" : "#e7ecf3");
      ctx.textAlign = "right";
      ctx.fillText(fmt(y), L - 9, Y(y), L - 28);
    }
    ctx.strokeStyle = "#d4ddea";
    ctx.strokeRect(L, T, w, h);
    ctx.textAlign = "center";
    ctx.font = "12px Inter, sans-serif";
    ctx.fillStyle = "#465872";
    ctx.fillText(xlabel, L + w / 2, H - 14);
    ctx.save();
    ctx.translate(15, T + h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(ylabel, 0, 0);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(L, T, w, h);
    ctx.clip();
    if (heat) {
      ctx.drawImage(
        bitmap,
        X(full[0]),
        Y(full[1]),
        X(full[1]) - X(full[0]),
        Y(full[0]) - Y(full[1]),
      );
    }
    for (const s of series) {
      if (s.off) continue;
      ctx.strokeStyle = ctx.fillStyle = s.color;
      ctx.lineWidth = s.width || 1.8;
      ctx.lineJoin = "round";
      if (!s.scatter) {
        ctx.beginPath();
        for (const [x, y] of s.points) ctx.lineTo(X(x), Y(y));
        ctx.stroke();
        if (s.fill) {
          ctx.lineTo(X(s.points.at(-1)[0]), T + h);
          ctx.lineTo(X(s.points[0][0]), T + h);
          ctx.closePath();
          ctx.globalAlpha = 0.09;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
      if (s.scatter || s.markers) {
        for (const [x, y] of s.points) {
          ctx.beginPath();
          ctx.arc(X(x), Y(y), s.scatter ? 3 : 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = s.outline || s.color;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // Zoom about a pointer anchor. Line plots retain a fixed amplitude scale.
  function shift(bounds, view, anchor, factor, delta = 0) {
    const width = clamp(span(view) * factor, span(bounds) / 100, span(bounds));
    const start = clamp(
      anchor + ((view[0] - anchor) * width) / span(view) + delta,
      bounds[0],
      bounds[1] - width,
    );
    return [start, start + width];
  }
  function zoom(factor, x = L + w / 2, y = T + h / 2) {
    range = shift(full, range, fromX(x), factor);
    if (heat || images) yr = shift(options.y, yr, fromY(y), factor);
    schedule();
  }
  canvas.onwheel = (e) => {
    e.preventDefault();
    zoom(e.deltaY > 0 ? 1.25 : 0.8, e.offsetX, e.offsetY);
  };
  canvas.ondblclick = reset;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = [e.offsetX, e.offsetY, range, yr];
  };
  canvas.onlostpointercapture = () => (drag = null);
  canvas.onpointerleave = () => (tip.hidden = true);
  canvas.onpointermove = (e) => {
    const x = e.offsetX,
      y = e.offsetY;
    if (drag) {
      range = shift(full, drag[2], 0, 1, ((drag[0] - x) * span(drag[2])) / w);
      if (heat || images) yr = shift(options.y, drag[3], 0, 1, ((y - drag[1]) * span(drag[3])) / h);
      schedule();
      return;
    }
    if (x < L || x >= L + w || y < T || y >= T + h) {
      tip.hidden = true;
      return;
    }
    const u = fromX(x),
      v = fromY(y);
    if (images) {
      const d = window.devicePixelRatio || 1;
      const rgb = ctx.getImageData(x * d, y * d, 1, 1).data.slice(0, 3);
      tip.textContent = `(${Math.floor(u)}, ${Math.floor(options.y[1] - v)})\nRGB  ${rgb.join(", ")}`;
    } else if (heat) {
      const idx = (t) =>
        clamp(
          Math.round(((t - full[0]) / span(full)) * (heat.axis.length - 1)),
          0,
          heat.axis.length - 1,
        );
      tip.textContent = `x = ${fmt(heat.axis[idx(u)])}   y = ${fmt(heat.axis[idx(v)])}\nf = ${fmt(heat.values[idx(v)][idx(u)])}`;
    } else {
      tip.textContent = series
        .filter((s) => !s.off)
        .map((s) => {
          const [a, b] = nearest(s.points, u);
          return `${s.name}   ${fmt(a)}${options.unit || ""}  ·  ${fmt(b)}`;
        })
        .join("\n");
    }
    tip.hidden = !tip.textContent;
    tip.style.left = clamp(x + 14, 4, W - tip.offsetWidth - 4) + "px";
    tip.style.top = clamp(y - tip.offsetHeight - 10, 4, H - tip.offsetHeight - 4) + "px";
  };
  card.querySelectorAll(".legend button").forEach(
    (button, i) =>
      (button.onclick = () => {
        series[i].off = !series[i].off;
        button.classList.toggle("off", series[i].off);
        button.setAttribute("aria-pressed", !series[i].off);
        schedule();
      }),
  );
  card.querySelector(".controls").onclick = (e) => {
    switch (e.target.closest("button")?.dataset.action) {
      case "plus":
        zoom(0.6);
        break;
      case "minus":
        zoom(1.6);
        break;
      case "fit":
        range = full;
        yr = options.y;
        schedule();
        break;
      case "expand":
        card.classList.toggle("expanded");
        break;
    }
  };
  const observer = new ResizeObserver(schedule);
  observer.observe(canvas);
  observers.push(observer);
  if (images) {
    const picker = card.querySelector("select");
    picker.value = options.view;
    showImage(picker.value);
  }
  if (selector)
    card.querySelector("select").onchange = (e) => {
      if (images) {
        options.onview(e.target.value);
        showImage(e.target.value);
      } else {
        options.onselect(e.target.value);
        yr = options.y;
        ylabel = options.ylabel;
        options.series.forEach((s, i) => {
          s.off = series[i].off;
        });
        series = options.series;
        schedule();
      }
    };
  card.highlight = (box) => {
    region = box;
    const picker = card.querySelector("select");
    if (picker.value !== "contours") {
      picker.value = "contours";
      options.onview("contours");
      showImage("contours");
    }
    reset();
  };
  return card;
}
