// Shared line icons. All paths use a 24-unit grid.
const paths = {
  signal: "M1 12h3l3-9 5 18 4-15 3 6h4",
  optimize: "M4 18 9 9l6 6 6-11M16 4h5v5M3 3v18h19",
  image:
    "M3 5q0-2 2-2h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2ZM3 17l5-5 4 4 4-6 5 6M10 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  help: "M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 0-1 2M12 17h.01",
  settings: "M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 4v4h4V4ZM13 10v4h4v-4ZM7 16v4h4v-4Z",
  reset: "M3 10a9 9 0 1 1 1 7M3 4v6h6",
  folder: "M3 19 6 9h16l-3 10H3L2 5h7l2 2h7v2",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  play: "M6 4v16l14-8Z",
  close: "M5 5l14 14M19 5 5 19",
  expand: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  plus: "M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M6 10h8M10 6v8",
  minus: "M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M6 10h8",
  fit: "M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M7 8h10v8H7Z",
  wave: "M1 12q5-18 11 0t11 0",
  fft: "M3 17v-5m4 5V7m5 10V3m5 14V9m4 8v-4M2 21h20",
  clock: "M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M12 6v6l4 2",
  peak: "M2 18h5L12 5l5 13h5M3 5h2m14 0h2",
  check: "M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M7 12l3 3 7-7",
  down: "M6 9l6 6 6-6",
  file: "M5 3h9l5 5v13H5ZM14 3v6h5",
  layers: "M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5",
};
export const icon = (name) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${name === "play" ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
