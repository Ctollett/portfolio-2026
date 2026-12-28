"use client";

// Isolate: an encyclopedia index of plates. Selecting one isolates it the
// way a shallow depth of field does: the chosen plate holds still and sharp
// where it sits, and every other plate is thrown out of focus toward the
// lens, growing outward from the selection as if the camera pushed in on it.
// Built on the shared glass print (lib/optics/glass).

import { useEffect, useMemo, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { DesktopOnlyLab } from "@/components/DesktopOnlyLab";
import { useTuning } from "@/components/TuningPanel";
import { GlassCard, GLASS_DEFAULTS, thinLens, type GlassCardHandle } from "@/lib/optics/glass";
import { PRODUCTS } from "./entries";

// The products (see entries.ts), in grid order.
const PLATES = PRODUCTS;
// 8 x 3 cells, full: twenty-four products in four colours.
const COLS = 8;
const ROWS = 3;

const INK = "#262523";
// A brighter, near white page (was Arrival's #EFEAE0); the glass rim picks it up.
const PAGE = "#F7F6F2";
// The grid's panel, a step darker and warmer than the page, and its rules.
const CELL_BG = "#EFEDE8";
const RULE = "#BDB9B0";
const MONO = "'PP Supply Mono', monospace";
const DISPLAY = "'PP Editorial New', Georgia, serif";
const SANS = "'PP Neue Montreal', Helvetica, sans-serif";

// The entry, set like a small vertical magazine ad: the plate centred, a
// column of text under it as wide as the plate, everything flush left to the
// plate's edge. Sizes and gaps on the 4pt scale, px.
const ENTRY_GAP = 16; // plate to text
const ENTRY_TEXT_H = 180; // the text block, roughly: figure line, title, paragraph
// The plate's centre, three.js px (y up), so plate and text sit centred together.
const ENTRY_Y = (ENTRY_GAP + ENTRY_TEXT_H) / 2;

// A product grid (Colton's reference): tall cells about 5:6, no gaps, ruled
// by dotted hairlines; each plate sits square and centred in the space above
// its label. Px, on the 4pt scale.
const CELL_RATIO = 0.83; // width / height
const FILL = 0.6; // plate size, of the cell's smaller side
const LABEL_PAD = 12; // label inset from the cell's bottom-left corner
const LABEL_ROOM = 44; // the label's share of the cell's height: two 16px lines and the inset
const MARGIN_X = 120;
const MARGIN_Y = 88;
// Colour fade, per second: about half a second to turn.
const COLOR_RATE = 6;

type Tuning = {
  bulge: number;
  lensCA: number;
  lensCurve: number;
  lensWarp: number;
  stretch: number;
  jelly: number;
  jellyDamp: number;
  spread: number;
  follow: number;
  stagger: number;
  outZ: number;
  dip: number;
  dipTime: number;
  entrySize: number;
  entryPace: number;
  moveDelay: number;
  scatter: number;
  vary: number;
  stiffness: number;
  damping: number;
  aperture: number;
  maxBlur: number;
};

type Layout = {
  // The plate's size at rest (square).
  cw: number;
  ch: number;
  // A cell's width and height at rest, and the grid's extent.
  px: number;
  py: number;
  w: number;
  h: number;
  // Each plate's rest centre, and its cell's column and row.
  cells: { x: number; y: number; c: number; r: number }[];
};

// In three.js px from the canvas centre, y up, sized to fit the frame.
function makeLayout(vw: number, vh: number): Layout {
  const availW = vw - MARGIN_X * 2;
  const availH = vh - MARGIN_Y * 2;
  const px = Math.floor(Math.min(availW / COLS, (availH / ROWS) * CELL_RATIO));
  const py = Math.round(px / CELL_RATIO);
  const w = COLS * px;
  const h = ROWS * py;
  const plate = Math.max(32, Math.round(Math.min(px, py - LABEL_ROOM) * FILL));
  const cells = PLATES.map((_, i) => {
    const c = i % COLS;
    const r = Math.floor(i / COLS);
    // Centred in the cell's space above the label.
    return { x: -w / 2 + px / 2 + c * px, y: h / 2 - py / 2 - r * py + LABEL_ROOM / 2, c, r };
  });
  return { cw: plate, ch: plate, px, py, w, h, cells };
}

type Card = { ssx: number; ssy: number; vsx: number; vsy: number; z: number; v: number; goal: number; next: number; startAt: number; dipEnd: number; pace: number; dipK: number; fade: number; hi: number };

type World = {
  cards: Card[];
  handles: (GlassCardHandle | null)[];
  labels: (HTMLElement | null)[];
  layout: Layout;
  selected: number;
  time: number;
  // Set by a card click, so the page's own click handler lets it through.
  picked: boolean;
  // The plate under the pointer or the keyboard focus: it turns to colour.
  lit: number;
  // Hover lives here, not in React state: a re-render of every card on each
  // plate crossed cost frames, and the springs caught up with a pop.
  hovered: number;
  focused: number;
  root: HTMLElement | null;
  // The pointer in three.js px (y up), and whether it is over the grid.
  pointer: { x: number; y: number; on: boolean };
  // The bulge: its focus and strength, on critically damped springs.
  bulge: { x: number; y: number; amp: number; vx: number; vy: number; va: number };
  // The plate the others grow away from when leaving; kept until they're home.
  anchorIdx: number;
  // Where the selected plate sat in the grid when chosen: the others grow
  // away from here even as it moves to the centre.
  anchorRect: { x: number; y: number; w: number; h: number };
  // The selected plate's move to the centre, 0 in the grid, 1 centred.
  entry: { k: number; v: number; at: number };
  entryEl: HTMLElement | null;
  rects: { x: number; y: number; w: number; h: number }[];
  // Scratch: direction of the last lensAt, away from the bulge's centre.
  lensDir: { x: number; y: number };
  // Each plate's cell magnification along x and y, from the bulge.
  magX: Float64Array;
  magY: Float64Array;
  // Viewport, px.
  vw: number;
  vh: number;
  // Column widths and row heights after the bulge (scratch, reused).
  tx: Float64Array;
  ty: Float64Array;
  // Rule positions after the bulge: COLS + 1 verticals, ROWS + 1 horizontals.
  colX: Float64Array;
  rowY: Float64Array;
  // The ruled panel, its lines and the cell labels, moved every frame.
  grid: { el: HTMLElement | null; v: (HTMLElement | null)[]; h: (HTMLElement | null)[]; o: number };
};

function makeWorld(): World {
  return {
    cards: PLATES.map(() => ({ ssx: 1, ssy: 1, vsx: 0, vsy: 0, z: 0, v: 0, goal: 0, next: 0, startAt: 0, dipEnd: 0, pace: 1, dipK: 1, fade: 1, hi: 0 })),
    handles: [],
    labels: [],
    layout: { cw: 1, ch: 1, px: 1, py: 1, w: 1, h: 1, cells: [] },
    selected: -1,
    time: 0,
    picked: false,
    lit: -1,
    hovered: -1,
    focused: -1,
    root: null,
    pointer: { x: 0, y: 0, on: false },
    bulge: { x: 0, y: 0, amp: 0, vx: 0, vy: 0, va: 0 },
    anchorIdx: -1,
    anchorRect: { x: 0, y: 0, w: 1, h: 1 },
    entry: { k: 0, v: 0, at: 0 },
    entryEl: null,
    rects: PLATES.map(() => ({ x: 0, y: 0, w: 1, h: 1 })),
    lensDir: { x: 0, y: 0 },
    magX: new Float64Array(PLATES.length).fill(1),
    magY: new Float64Array(PLATES.length).fill(1),
    vw: 1,
    vh: 1,
    tx: new Float64Array(COLS),
    ty: new Float64Array(COLS),
    colX: new Float64Array(COLS + 1),
    rowY: new Float64Array(ROWS + 1),
    grid: { el: null, v: [], h: [], o: 1 },
  };
}

function smoothstep(x: number, a: number, b: number) {
  const k = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return k * k * (3 - 2 * k);
}

// Distance on screen from plate i to plate j, in column widths. Measured in
// px, not cells, so the wave front is a true circle (rows sit farther apart
// than columns).
function gridDist(w: World, i: number, j: number) {
  const a = w.layout.cells[i];
  const b = w.layout.cells[j];
  return Math.hypot(a.x - b.x, a.y - b.y) / w.layout.px;
}

// A wave: each plate leaves when a ring spreading from the selection at a
// steady speed reaches it, nearest neighbours first.
function select(w: World, i: number, t: Tuning) {
  w.picked = true;
  if (w.selected === i) return release(w, t);
  if (w.selected >= 0) return;
  // Not while the last plate is still gliding home from the centre.
  if (w.entry.k > 0.05) return;
  w.selected = i;
  w.anchorIdx = i;
  w.anchorRect = { ...w.rects[i] };
  // The plate sets off once its neighbours are on their way.
  w.entry.at = w.time + t.moveDelay;
  w.cards.forEach((card, j) => {
    card.next = j === i ? 0 : exitDepth(w, w.rects[j], w.rects[i], t);
    // The ring sets the order; each plate adds its own delay, pace and
    // draw-back, drawn fresh each time, so the front breaks up like a real
    // wave instead of a perfect circle.
    card.startAt = w.time + (j === i ? 0 : Math.max(0, gridDist(w, i, j) - 1) * t.stagger + Math.random() * t.scatter);
    card.dipEnd = card.startAt + t.dipTime * (0.7 + Math.random() * 0.6);
    card.pace = 1 + (Math.random() * 2 - 1) * t.vary;
    card.dipK = 0.5 + Math.random();
  });
}

// The way back reverses it: the farthest return first, landing inward.
function release(w: World, t: Tuning) {
  const i = w.selected;
  if (i < 0) return;
  w.selected = -1;
  let far = 0;
  w.cards.forEach((_, j) => (far = Math.max(far, gridDist(w, i, j))));
  w.cards.forEach((card, j) => {
    card.next = 0;
    // The return is scattered too, more lightly.
    card.startAt = w.time + (far - gridDist(w, i, j)) * t.stagger * 0.6 + Math.random() * t.scatter * 0.5;
    card.dipEnd = card.startAt;
    card.pace = 1 + (Math.random() * 2 - 1) * t.vary * 0.5;
  });
}

function markFocus(w: World, i: number) {
  w.focused = i;
}

function bindRoot(w: World, el: HTMLElement | null) {
  w.root = el;
}

function consumePick(w: World) {
  const p = w.picked;
  w.picked = false;
  return p;
}

function bindHandle(w: World, i: number, h: GlassCardHandle | null) {
  w.handles[i] = h;
}

function bindEntry(w: World, el: HTMLElement | null) {
  w.entryEl = el;
}

function bindGrid(w: World, el: HTMLElement | null) {
  w.grid.el = el;
}

function bindRule(w: World, axis: "v" | "h", k: number, el: HTMLElement | null) {
  w.grid[axis][k] = el;
}

function bindLabel(w: World, i: number, el: HTMLElement | null) {
  w.labels[i] = el;
}

function setLayout(w: World, l: Layout, vw: number, vh: number) {
  w.layout = l;
  w.vw = vw;
  w.vh = vh;
}

// Room a defocused plate's soft edge takes beyond its rect, px: blur (up to
// 45) plus the lateral colour split (about 20) and halation, with room over.
// 64 left a faint coloured edge lingering in the corners.
const EXIT_MARGIN = 120;

// Whether a rect centred at (x, y), with half-size (hw, hh), is wholly
// outside the viewport, its soft edge included.
function offscreen(w: World, x: number, y: number, hw: number, hh: number) {
  const ex = w.vw / 2 + EXIT_MARGIN;
  const ey = w.vh / 2 + EXIT_MARGIN;
  return x - hw > ex || x + hw < -ex || y - hh > ey || y + hh < -ey;
}

// How far toward the lens plate j must go, growing away from plate a, to
// clear the frame entirely: the smallest scale that puts it off-screen,
// as a depth. Never shallower than t.outZ.
type Rect = { x: number; y: number; w: number; h: number };

function exitDepth(w: World, r: Rect, o: Rect, t: Tuning) {
  for (let s = 1; s < 120; s *= 1.04) {
    if (offscreen(w, o.x + (r.x - o.x) * s, o.y + (r.y - o.y) * s, (r.w * s) / 2, (r.h * s) / 2)) {
      return Math.min(t.outZ, -Math.log(s * 1.08));
    }
  }
  return -Math.log(120);
}

// ---------------------------------------------------------------- fisheye
//
// A Cartesian fisheye (after Sarkar and Brown, 1992), per axis, in the way
// the macOS Dock magnifies: each plate's size is the area of a Gaussian bump
// (centred on the pointer) that it covers, and all sizes are rescaled so the
// grid keeps its outer size. Gutters and label strips keep their width.
// Sizes are smooth functions of the pointer everywhere, so nothing changes
// pace as the pointer crosses from plate to gutter to plate.
//
// Tried and dropped: pinning the exact spot under the pointer (by solving
// for the focus, or by scaling each side of it separately). With fixed
// gutters, that always puts a kink at every plate edge, felt as a jolt from
// column to column. The cost here: the grid can slide up to about a third
// of a plate under the pointer, as the Dock does.

type Axis = { n: number; lo: number; size: number; pitch: number };

// Abramowitz and Stegun 7.1.26: smooth, error under 1.5e-7.
function erf(x: number) {
  const s = Math.sign(x);
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return s * y;
}

// Each plate's size along the axis for a focus at f, into out.
function fishSizes(ax: Axis, f: number, amp: number, sigma: number, out: Float64Array) {
  const k0 = (Math.sqrt(Math.PI) / 2) * sigma * amp;
  let sum = 0;
  for (let k = 0; k < ax.n; k++) {
    const c0 = ax.lo + k * ax.pitch;
    out[k] = ax.size + k0 * (erf((c0 + ax.size - f) / sigma) - erf((c0 - f) / sigma));
    sum += out[k];
  }
  const K = (ax.n * ax.size) / sum;
  for (let k = 0; k < ax.n; k++) out[k] *= K;
}

// Magnification of the middle plate with the focus on it.
function fishPeak(ax: Axis, amp: number, sigma: number, tmp: Float64Array) {
  const m = Math.floor(ax.n / 2);
  fishSizes(ax, ax.lo + m * ax.pitch + ax.size / 2, amp, sigma, tmp);
  return tmp[m] / ax.size;
}

// The row strength that matches a magnification, so the focused plate stays
// square though the grid has twice as many columns. Depends on the bulge's
// strength alone, so it can't swing as the pointer moves.
function fishAmpFor(ax: Axis, sigma: number, m: number, tmp: Float64Array) {
  let a = 0;
  let b = 40;
  for (let i = 0; i < 30; i++) {
    const c = (a + b) / 2;
    if (fishPeak(ax, c, sigma, tmp) < m) a = c;
    else b = c;
  }
  return (a + b) / 2;
}

// How strongly the lens's edge acts on a plate at rect r, 0 to 1 (and its
// unit direction away from the bulge's centre, into w.lensDir). Peaks one
// lens radius out (r e^((1 - r^2)/2) is 1 at r = 1), where a magnifier's
// edge fringe and pull are strongest, and scales with the bulge's strength.
function lensAt(w: World, t: Tuning, r: Rect) {
  const b = w.bulge;
  const R = Math.max(t.spread * w.layout.px, 1);
  const dx = r.x - b.x;
  const dy = r.y + b.y; // b.y is held in -y
  const d = Math.hypot(dx, dy);
  if (d < 1e-3 || b.amp <= 0) return 0;
  w.lensDir.x = dx / d;
  w.lensDir.y = dy / d;
  const q = d / R;
  const presence = Math.min(b.amp / Math.max(t.bulge, 1e-3), 1);
  return presence * q * Math.exp((1 - q * q) / 2);
}

function setPointer(w: World, x: number, y: number, on: boolean) {
  w.pointer.x = x;
  w.pointer.y = y;
  w.pointer.on = on;
}

// Keyboard focus aims the bulge at the focused plate.
function aimAt(w: World, i: number) {
  const c = w.layout.cells[i];
  if (c) setPointer(w, c.x, c.y, true);
}

// Each plate's rect after the bulge, in three.js px.
function bulgeRects(w: World, t: Tuning, reduced: boolean, dt: number) {
  const L = w.layout;
  const b = w.bulge;
  // Columns run left to right; rows run down, so this works in -y.
  // The bulge magnifies whole cells (no gutters), so the rules stay straight.
  const ax: Axis = { n: COLS, lo: -L.w / 2, size: L.px, pitch: L.px };
  const ay: Axis = { n: ROWS, lo: -L.h / 2, size: L.py, pitch: L.py };
  // Aim at the pointer, or at the selected plate while it's isolated, so it
  // stays the largest.
  let px = w.pointer.x;
  let py = -w.pointer.y;
  // Strength fades out over 160px past the grid's edge rather than
  // switching off at it.
  const outside = Math.max(Math.abs(px) - L.w / 2, Math.abs(py) - L.h / 2, 0);
  let on = w.pointer.on ? 1 - smoothstep(outside, 16, 160) : 0;
  if (w.selected >= 0) {
    const c = L.cells[w.selected];
    px = c.x;
    py = -c.y;
    on = 1;
  }
  // Critically damped springs (omega = follow): they keep their velocity
  // between pointer events, so the bulge glides instead of stepping.
  const om = t.follow;
  const sub = 2;
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    if (on > 0) {
      b.vx += (om * om * (px - b.x) - 2 * om * b.vx) * h;
      b.vy += (om * om * (py - b.y) - 2 * om * b.vy) * h;
      b.x += b.vx * h;
      b.y += b.vy * h;
    }
    b.va += (om * om * ((reduced ? 0 : t.bulge) * on - b.amp) - 2 * om * b.va) * h;
    b.amp = Math.max(0, b.amp + b.va * h);
  }

  const live = b.amp > 0.002;
  if (live) {
    const sgx = t.spread * L.px;
    const sgy = t.spread * L.py;
    const ampY = fishAmpFor(ay, sgy, fishPeak(ax, b.amp, sgx, w.tx), w.ty);
    fishSizes(ax, b.x, b.amp, sgx, w.tx);
    fishSizes(ay, b.y, ampY, sgy, w.ty);
  }
  // Rules: where each column and row boundary falls (three.js x; rows in -y).
  let x = ax.lo;
  let y = ay.lo;
  for (let k = 0; k <= COLS; k++) {
    w.colX[k] = x;
    if (k < COLS) x += live ? w.tx[k] : L.px;
  }
  for (let k = 0; k <= ROWS; k++) {
    w.rowY[k] = y;
    if (k < ROWS) y += live ? w.ty[k] : L.py;
  }
  // Each plate: square, scaled with the smaller of its cell's two
  // magnifications, centred in the space above the label.
  L.cells.forEach((c, j) => {
    const cl = w.colX[c.c];
    const cwid = w.colX[c.c + 1] - cl;
    const ct = w.rowY[c.r];
    const chei = w.rowY[c.r + 1] - ct;
    w.magX[j] = cwid / L.px;
    w.magY[j] = chei / L.py;
    const k = Math.min(w.magX[j], w.magY[j]);
    const r = w.rects[j];
    r.w = L.cw * k;
    r.h = L.ch * k;
    r.x = cl + cwid / 2;
    r.y = -(ct + (chei - LABEL_ROOM * (chei / L.py)) / 2);
  });
}

function step(w: World, t: Tuning, reduced: boolean, dtIn: number) {
  const dt = Math.min(dtIn, 1 / 20);
  w.time += dt;
  const L = w.layout;
  if (!L.cells.length) return;
  bulgeRects(w, t, reduced, dt);
  // Hover is the cell under the pointer, found from the rules: the whole
  // cell is the target, as in a product grid, not just the plate.
  w.hovered = -1;
  if (w.pointer.on && w.selected < 0) {
    const qx = w.pointer.x;
    const qy = -w.pointer.y;
    let c = -1;
    let r = -1;
    for (let k = 0; k < COLS; k++) if (qx >= w.colX[k] && qx < w.colX[k + 1]) c = k;
    for (let k = 0; k < ROWS; k++) if (qy >= w.rowY[k] && qy < w.rowY[k + 1]) r = k;
    const idx = r * COLS + c;
    if (c >= 0 && r >= 0 && idx < PLATES.length) w.hovered = idx;
  }
  w.lit = w.hovered >= 0 ? w.hovered : w.focused;
  // The ruled grid fades away while a plate is isolated, and returns with
  // the others.
  const g = w.grid;
  g.o += ((w.selected < 0 ? 1 : 0) - g.o) * (reduced ? 1 : 1 - Math.exp(-dt * 8));
  if (g.el) g.el.style.opacity = g.o.toFixed(3);
  g.v.forEach((v, k) => v && (v.style.transform = `translateX(${w.colX[k].toFixed(1)}px)`));
  g.h.forEach((h, k) => h && (h.style.transform = `translateY(${w.rowY[k].toFixed(1)}px)`));
  if (w.root) {
    const cur = w.hovered >= 0 && w.selected < 0 ? "pointer" : "default";
    if (w.root.style.cursor !== cur) w.root.style.cursor = cur;
  }
  const anchor = w.anchorIdx >= 0 ? w.anchorRect : { x: 0, y: 0 };

  // The selected plate's glide to the centre, on a critically damped spring.
  const e = w.entry;
  const goal = w.selected >= 0 && w.time >= e.at ? 1 : 0;
  if (reduced) {
    e.k = goal;
    e.v = 0;
  } else {
    const om = t.entryPace;
    e.v += (om * om * (goal - e.k) - 2 * om * e.v) * dt;
    e.k += e.v * dt;
  }
  const ek = Math.min(Math.max(e.k, 0), 1);
  const es = t.entrySize;
  // The text comes into focus once the plate has nearly arrived.
  if (w.entryEl) {
    const o = smoothstep(ek, 0.75, 1);
    w.entryEl.style.opacity = o.toFixed(3);
    w.entryEl.style.filter = o < 0.99 ? `blur(${((1 - o) * 6).toFixed(2)}px)` : "";
    w.entryEl.style.transform = `translateY(${((1 - o) * 8).toFixed(1)}px)`;
  }

  w.cards.forEach((card, j) => {
    const cell = L.cells[j];
    let base = w.rects[j];
    // The selected plate moves from its place in the grid to the centre.
    if (j === w.anchorIdx && ek > 0) {
      const g = w.rects[j];
      base = { x: g.x * (1 - ek), y: g.y + (ENTRY_Y - g.y) * ek, w: g.w + (es - g.w) * ek, h: g.h + (es - g.h) * ek };
    }
    // A leaving plate re-checks every frame how deep it must go to clear the
    // frame, and only ever goes deeper: the grid under it keeps settling
    // after the click (the bulge moves onto the selection), and a depth set
    // once at the click left corner plates stopped just short of the edge.
    if (w.selected >= 0 && j !== w.selected && card.next < 0) {
      card.next = Math.min(card.next, exitDepth(w, w.rects[j], w.anchorRect, t));
    }
    // As the wave reaches a plate it draws back first: it sinks into the
    // page, a little small and soft, for dipTime, then the spring throws it
    // forward past the viewer, like water pulling back before a wave breaks.
    // (A velocity kick alone was swallowed by the stiff spring: ~13ms.)
    if (w.time >= card.startAt) card.goal = card.next < 0 && w.time < card.dipEnd && !reduced ? t.dip * card.dipK : card.next;

    let scale = 1;
    let blur = 0;
    let behind = false;
    let near = 0;
    if (reduced) {
      // No depth: the others simply fade.
      const target = card.goal < 0 ? 0 : 1;
      card.fade += (target - card.fade) * Math.min(dt * 6, 1);
      card.z = card.goal < 0 ? -0.001 : 0;
    } else {
      // A critically damped spring on depth, substepped.
      const sub = 4;
      const h = dt / sub;
      for (let s = 0; s < sub; s++) {
        // Pace scales the spring's frequency, keeping its damping ratio.
        card.v += (t.stiffness * card.pace * card.pace * (card.goal - card.z) - t.damping * card.pace * card.v) * h;
        card.z += card.v * h;
      }
      const l = thinLens(card.z, { aperture: t.aperture, maxBlur: t.maxBlur });
      scale = l.scale;
      blur = l.blur;
      behind = l.behind;
      near = l.near;
      // Gone by the time it's that close; nothing to see past the frame.
      // No fade: a leaving plate stays solid until it has left the frame,
      // then stops drawing.
      card.fade = 1;
    }

    // Full colour throughout: the products are their colour. (Black and white
    // at rest turned the reds near black.) The plate in hand brightens its
    // label, eased instead of switched.
    const want = j === w.selected || (w.selected < 0 && j === w.lit) ? 1 : 0;
    card.hi += (want - card.hi) * (reduced ? 1 : 1 - Math.exp(-dt * COLOR_RATE * 2));

    // Leaving plates grow away from the anchor, so neighbours pass by the
    // selected plate instead of across it.
    const x = anchor.x + (base.x - anchor.x) * scale;
    const y = anchor.y + (base.y - anchor.y) * scale;
    const sx = base.w / L.cw;
    const sy = base.h / L.ch;
    if (!reduced && card.z < -0.05 && offscreen(w, x, y, (base.w * scale) / 2, (base.h * scale) / 2)) card.fade = 0;
    // Through the bulge, as through a magnifier: lateral colour that is
    // zero at the pointer and strongest toward the lens's edge, pointing
    // away from it, and glass that curves more as its cell grows.
    // Approximate, not traced: subtle on purpose.
    const lens = lensAt(w, t, base) * (1 - smoothstep(-card.z, 0, 0.1)) * (j === w.anchorIdx ? 1 - ek : 1);
    // Magnification in the grid (not the entry's size, which would read as
    // a huge lens), and how far this plate is into the full view: there,
    // every distortion fades out so the photograph is clear.
    const g = w.rects[j];
    const mag = Math.min(g.w / L.cw, g.h / L.ch);
    const clear = j === w.anchorIdx ? ek : 0;

    // Organic: a plate takes part of its own cell's shape (stretch 0 keeps it
    // square, 1 fills the cell's proportions), and follows that shape on
    // its own soft, slightly underdamped spring, so it lags and settles a
    // beat behind the bulge instead of scaling in lockstep.
    const km = Math.max(Math.min(w.magX[j], w.magY[j]), 1e-3);
    const relax = j === w.anchorIdx ? 1 - ek : 1;
    const tsx = Math.pow(w.magX[j] / km, t.stretch * relax);
    const tsy = Math.pow(w.magY[j] / km, t.stretch * relax);
    if (reduced) {
      card.ssx = tsx;
      card.ssy = tsy;
    } else {
      const om = t.jelly;
      const ze = t.jellyDamp;
      card.vsx += (om * om * (tsx - card.ssx) - 2 * ze * om * card.vsx) * dt;
      card.vsy += (om * om * (tsy - card.ssy) - 2 * ze * om * card.vsy) * dt;
      card.ssx += card.vsx * dt;
      card.ssy += card.vsy * dt;
    }
    w.handles[j]?.set({
      x,
      y,
      scale,
      sx: sx * card.ssx,
      sy: sy * card.ssy,
      blur,
      behind,
      near,
      opacity: card.fade,
      order: card.z < -0.002 ? 100 + j : j,
      color: 1,
      cax: t.lensCA * lens * w.lensDir.x,
      cay: t.lensCA * lens * w.lensDir.y,
      // The pull: the side of the image facing the bulge's centre reads larger.
      lwx: -t.lensWarp * lens * w.lensDir.x,
      lwy: -t.lensWarp * lens * w.lensDir.y,
      // The glass's own barrel and warp, plus the lens's extra curvature,
      // all fade to nothing in the full view; its rim light and sheen stay.
      bulge: (GLASS_DEFAULTS.bulge + t.lensCurve * Math.max(0, mag - 1)) * (1 - clear),
      refract: GLASS_DEFAULTS.refract * (1 - clear),
      glassGrain: GLASS_DEFAULTS.glassGrain * (1 - clear),
    });

    // The cell's label, at its bottom-left inside the cell: it moves with
    // the bulge, and fades as its plate leaves (the selected plate's gives
    // way to the entry).
    const el = w.labels[j];
    if (el) {
      const leave = reduced ? 1 - card.fade : smoothstep(-card.z, 0.0, 0.25);
      el.style.opacity = String((1 - leave) * (j === w.anchorIdx ? 1 - ek : 1));
      const lx = w.colX[cell.c] + LABEL_PAD;
      const ly = w.rowY[cell.r + 1] - LABEL_PAD;
      el.style.transform = `translate(${lx.toFixed(1)}px, ${ly.toFixed(1)}px) translateY(-100%)`;
      const figEl = el.children[0] as HTMLElement | undefined;
      if (figEl) figEl.style.opacity = (0.45 + 0.45 * card.hi).toFixed(3);
    }
  });
}

function Cards({ world, t, reduced }: { world: World; t: Tuning; reduced: boolean }) {
  const size = useThree((s) => s.size);
  const layout = useMemo(() => makeLayout(size.width, size.height), [size.width, size.height]);
  useEffect(() => setLayout(world, layout, size.width, size.height), [world, layout, size.width, size.height]);
  useFrame((_, dt) => step(world, t, reduced, dt));

  return PLATES.map((p, i) => (
    <GlassCard
      key={p.src}
      ref={(h) => bindHandle(world, i, h)}
      src={p.src}
      width={layout.cw}
      height={layout.ch}
      x={layout.cells[i].x}
      y={layout.cells[i].y}
      radius={Math.max(3, Math.round(layout.ch * 0.035))}
      // Room to grow: the selected plate is about 2.2x its grid size as the
      // entry, and a leaving plate many times larger (but soft by then).
      resolution={Math.min(768, Math.round(layout.ch * 5))}
      color={1}
      // The glass rim picks up the panel it sits on.
      page={CELL_BG}
    />
  ));
}

function IsolateContent() {
  const t = useTuning({
    // The bulge: peak magnification, its reach in plates, and how fast it
    // follows (spring frequency; higher is tighter).
    bulge: { value: 0.8, min: 0, max: 4, step: 0.05 },
    // The lens: edge colour fringe at its peak (px), and how much more the
    // glass curves per unit of magnification.
    lensCA: { value: 0.8, min: 0, max: 6, step: 0.05 },
    lensCurve: { value: 0.6, min: 0, max: 3, step: 0.05 },
    // Organic distortion: the pull across each image toward the bulge, how
    // much a plate takes its cell's shape (0 square, 1 the cell), and the
    // softness of that shape's spring (frequency, damping ratio).
    lensWarp: { value: 0.35, min: 0, max: 0.8, step: 0.01 },
    stretch: { value: 0.6, min: 0, max: 1, step: 0.01 },
    jelly: { value: 11, min: 3, max: 30, step: 0.5 },
    jellyDamp: { value: 0.5, min: 0.15, max: 1, step: 0.01 },
    spread: { value: 1.6, min: 0.4, max: 4, step: 0.05 },
    follow: { value: 7, min: 1, max: 30, step: 0.5 },
    // The entry: the selected plate's size at the centre (x a grid plate),
    // its glide (spring frequency), and how long it waits for the wave.
    entrySize: { value: 240, min: 120, max: 480, step: 4 },
    entryPace: { value: 9, min: 2, max: 30, step: 0.5 },
    moveDelay: { value: 0.12, min: 0, max: 0.6, step: 0.01 },
    // The wave: seconds per column for the ring to travel, and the draw-back
    // each plate makes as it reaches it (depth into the page, and how long).
    stagger: { value: 0.05, min: 0, max: 0.2, step: 0.002 },
    dip: { value: 0.4, min: 0, max: 1, step: 0.01 },
    dipTime: { value: 0.1, min: 0, max: 0.4, step: 0.005 },
    // Randomness per plate: extra delay (s), and how much pace varies (+/-).
    scatter: { value: 0.14, min: 0, max: 0.5, step: 0.005 },
    vary: { value: 0.3, min: 0, max: 0.6, step: 0.01 },
    // The least depth a plate leaves to; each goes as deep as it needs to clear the frame.
    outZ: { value: -2.6, min: -4, max: -1, step: 0.05 },
    // A snap: stiff and a touch under critical damping (2 * sqrt(stiffness)
    // would be 19), so a returning plate lands with a crisp settle.
    stiffness: { value: 90, min: 2, max: 300, step: 1 },
    damping: { value: 15, min: 1, max: 40, step: 0.1 },
    aperture: { value: 72, min: 0, max: 200, step: 1 },
    maxBlur: { value: 45, min: 10, max: 120, step: 1 },
  });
  const world = useMemo(() => makeWorld(), []);
  const [selected, setSelected] = useState(-1);
  // The entry shown: the last plate selected, kept while its text fades out.
  const [entry, setEntry] = useState(0);
  const [focused, setFocused] = useState(-1);
  const [reduced, setReduced] = useState(false);
  const [vp, setVp] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const update = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const layout = useMemo(() => (vp ? makeLayout(vp.w, vp.h) : null), [vp]);

  const choose = (i: number) => {
    select(world, i, t);
    consumePick(world);
    setSelected(world.selected);
    if (world.selected >= 0) setEntry(world.selected);
  };
  const back = () => {
    release(world, t);
    setSelected(-1);
  };
  // A click on a cell selects its plate; any click while a plate is
  // isolated returns.
  const onPageClick = () => {
    if (world.selected >= 0) return back();
    if (world.hovered >= 0) choose(world.hovered);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return back();
      if (world.selected >= 0) return;
      const f = focused < 0 ? 0 : focused;
      let n = f;
      if (e.key === "ArrowRight") n = Math.min(PLATES.length - 1, f + 1);
      else if (e.key === "ArrowLeft") n = Math.max(0, f - 1);
      else if (e.key === "ArrowDown") n = Math.min(PLATES.length - 1, f + COLS);
      else if (e.key === "ArrowUp") n = Math.max(0, f - COLS);
      else if (e.key === "Enter" || e.key === " ") {
        if (focused >= 0) choose(focused);
        e.preventDefault();
        return;
      } else return;
      e.preventDefault();
      setFocused(n);
      aimAt(world, n);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => markFocus(world, focused), [world, focused]);
  const fig = (i: number) => `Fig. ${i + 1}`;

  return (
    <div
      tabIndex={0}
      onClick={onPageClick}
      onPointerMove={(e) => setPointer(world, e.clientX - window.innerWidth / 2, window.innerHeight / 2 - e.clientY, true)}
      onPointerLeave={() => setPointer(world, world.pointer.x, world.pointer.y, false)}
      aria-label="Isolate: a catalogue of abstract products. Select a plate to isolate it: it stays sharp where it is while the others are thrown out of focus toward the viewer. Arrow keys move between plates, Enter selects, Escape returns."
      ref={(el) => bindRoot(world, el)}
      style={{ position: "relative", width: "100vw", height: "100vh", overflow: "hidden", background: PAGE, color: INK, outline: "none" }}
    >
      {/* The ruled panel behind the plates: dotted hairlines on every cell
          edge, moved every frame with the bulge. */}
      {layout && (
        <div ref={(el) => bindGrid(world, el)} aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          <div style={{ position: "absolute", left: "50%", top: "50%", width: layout.w, height: layout.h, marginLeft: -layout.w / 2, marginTop: -layout.h / 2, background: CELL_BG }} />
          {Array.from({ length: COLS + 1 }, (_, k) => (
            <div
              key={`v${k}`}
              ref={(el) => bindRule(world, "v", k, el)}
              style={{ position: "absolute", left: "50%", top: "50%", height: layout.h, marginTop: -layout.h / 2, borderLeft: `1px dotted ${RULE}` }}
            />
          ))}
          {Array.from({ length: ROWS + 1 }, (_, k) => (
            <div
              key={`h${k}`}
              ref={(el) => bindRule(world, "h", k, el)}
              style={{ position: "absolute", top: "50%", left: "50%", width: layout.w, marginLeft: -layout.w / 2, borderTop: `1px dotted ${RULE}` }}
            />
          ))}
        </div>
      )}

      <Canvas
        linear
        flat
        orthographic
        camera={{ position: [0, 0, 1000], zoom: 1, near: 0.1, far: 4000 }}
        dpr={[1, 2]}
        gl={{ antialias: true, premultipliedAlpha: true }}
        style={{ position: "absolute", inset: 0 }}
      >
        <Cards world={world} t={t} reduced={reduced} />
      </Canvas>

      {/* Cell labels: the number, bottom-left in each cell; placed
          every frame from the rules. */}
      {layout &&
        PLATES.map((p, i) => (
          <div
            key={p.src}
            ref={(el) => bindLabel(world, i, el)}
            aria-hidden
            style={{ position: "absolute", left: "50%", top: "50%", pointerEvents: "none", fontFamily: SANS, fontSize: 12, lineHeight: "16px" }}
          >
            {/* Number only; the name is kept for the entry. */}
            <p style={{ margin: 0, opacity: 0.45, textDecoration: focused === i && selected < 0 ? "underline" : "none", textUnderlineOffset: 3 }}>
              {String(i + 1).padStart(2, "0")}
            </p>
          </div>
        ))}

      {/* The entry: under the centred plate, coming into focus as it lands. */}
      {layout && (
        <div
          ref={(el) => bindEntry(world, el)}
          aria-hidden={selected < 0}
          style={{
            position: "absolute",
            left: "50%",
            top: `calc(50% + ${(-ENTRY_Y + t.entrySize / 2 + ENTRY_GAP).toFixed(1)}px)`,
            // As wide as the plate, flush to its left edge.
            width: t.entrySize,
            marginLeft: -t.entrySize / 2,
            textAlign: "left",
            pointerEvents: "none",
            opacity: 0,
          }}
        >
          <p style={{ ...MICRO, fontSize: 8, opacity: 0.55 }}>
            {fig(entry)} &nbsp;·&nbsp; {PLATES[entry].kind}
          </p>
          <h2 style={{ margin: "12px 0 0", fontFamily: DISPLAY, fontWeight: 400, fontSize: 20, lineHeight: "20px", letterSpacing: "-0.02em" }}>{PLATES[entry].label}</h2>
          <p style={{ margin: "12px 0 0", fontFamily: SANS, fontSize: 12, lineHeight: "16px", opacity: 0.8, textWrap: "pretty" }}>{PLATES[entry].text}</p>
        </div>
      )}

      <p aria-live="polite" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
        {selected >= 0 ? `${fig(selected)}, ${PLATES[selected].label}. ${PLATES[selected].text} Escape to return.` : ""}
      </p>

      <div style={{ ...LABEL, position: "absolute", top: 28, right: 32, textAlign: "right" }}>
        <p style={{ ...LABEL_P, fontSize: 10, opacity: 0.85 }}>28/12/26</p>
        <p style={{ ...LABEL_P, opacity: 0.5 }}>Near and soft</p>
      </div>
      <div style={{ ...LABEL, position: "absolute", left: 32, bottom: 28 }}>
        <p style={{ ...LABEL_P, fontSize: 10, opacity: 0.85 }}>Isolate</p>
        <p style={{ ...LABEL_P, opacity: 0.5 }}>Optics 001 · Focus</p>
      </div>
      <div style={{ ...LABEL, position: "absolute", right: 32, bottom: 28, textAlign: "right" }}>
        <p style={{ ...LABEL_P, opacity: 0.85 }}>{selected >= 0 ? `${fig(selected)} of ${PLATES.length}` : `${PLATES.length} plates`}</p>
        <p style={{ ...LABEL_P, opacity: 0.5 }}>{selected >= 0 ? "Click or Esc to return" : "Select a plate"}</p>
      </div>
    </div>
  );
}

const MICRO: React.CSSProperties = {
  margin: 0,
  fontFamily: MONO,
  fontSize: 7,
  lineHeight: 1,
  letterSpacing: "0.1em",
  textTransform: "uppercase",
  whiteSpace: "nowrap",
};
const LABEL: React.CSSProperties = {
  fontFamily: MONO,
  fontWeight: 400,
  fontSize: 8,
  letterSpacing: "0.12em",
  textTransform: "uppercase",
  pointerEvents: "none",
  display: "flex",
  flexDirection: "column",
  gap: 4,
  zIndex: 2,
};
const LABEL_P: React.CSSProperties = { margin: 0, whiteSpace: "nowrap" };

export default function Isolate() {
  return (
    <DesktopOnlyLab>
      <IsolateContent />
    </DesktopOnlyLab>
  );
}
