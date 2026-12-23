"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { DesktopOnlyLab } from "@/components/DesktopOnlyLab";
import { useTuning } from "@/components/TuningPanel";

// Glint: Black Print. The space photograph printed almost black on glossy
// paper, alone in a dark room under one lamp. No border, no type. Head-on it
// is a black rectangle. Two real surface effects are all that show it:
//   gloss differential: heavily inked areas (the black sky) are glossier than
//     lighter ones (the planet), so in the lamp's sheen the planet surfaces as
//     a shadow of itself, then sinks back into black as the angle changes;
//   spot gloss on the stars: they flash only at their angle, through a
//     vintage eight-point star filter.
// Move the pointer to tilt it through the light.

const PHOTO = "/glint-black-print/print.jpg"; // stand-in for any plate not yet added
// The set: three plates, after an old astronomy book (inspiration/
// mysterious.png), each with a dry caption. Images are Colton's; until a
// file exists the stand-in is used.
const PLATES = [
  // Whole Earth Catalog era photographs (Colton, Midjourney): muted color
  // offset prints, kept in color (mono: how far toward black-and-white).
  { src: "/glint-black-print/plate-1.jpg", numeral: "I", caption: "The Earth, half in sunlight.", mono: 0.1 },
  { src: "/glint-black-print/plate-2.jpg", numeral: "II", caption: "A spiral galaxy, seen face on.", mono: 0.1 },
  { src: "/glint-black-print/plate-3.jpg", numeral: "III", caption: "An emission nebula: gas glowing in the light of young stars.", mono: 0.1 },
];
// The print sits a little above center, leaving room for the caption.
const LIFT = -0.02; // of the viewport height (negative: a little below center, under the title)
const FADE = 0.5; // seconds to black, and back, between plates
const CARD_W = 848 / 1424; // the photograph's own proportions
const CARD_T = 0.006; // stock thickness
const TEX_W = 1191;
const TEX_H = 2000;
const BG: [number, number, number] = [0.85, 0.83, 0.78]; // an old science book: grey, yellowed cream
const PAGE_CSS = "rgb(217,212,199)";
const INK = "#2b2620";
// The title's ink: a matte, warm off-black, like printing ink soaked into
// old paper rather than a crisp screen black.
const TITLE_INK = "#3d3832";

const DISPLAY = "'PP Editorial New', Georgia, serif";
const SANS = "'PP Neue Montreal', Helvetica, sans-serif";
const MONO = "'PP Supply Mono', monospace";
const TITLE = "'Windsor', 'PP Editorial New', Georgia, serif";

// Back: a postcard back.
const BACK = {
  heading: "POST CARD",
  plate: "Plate 07",
  title: "Limb, with star field",
  caption:
    "The bright edge of a planet's disk, seen from orbit against the stars. Reproduced from a 1970s magazine plate.",
  seal: "ARCHIVE OF LIGHT · PLATE 07 · ",
  footLeft: "Optics 001 · Glint",
  edition: "03/25",
};

type Tuning = {
  cardHeight: number;
  maxTilt: number;
  stiffness: number;
  damping: number;
  follow: number;
  followDamp: number;
  lift: number;
  flipStiffness: number;
  flipDamping: number;
  lightX: number;
  lightY: number;
  lightZ: number;
  ambient: number;
  glint: number;
  glintWidth: number;
  grain: number;
  starHi: number;
  emboss: number;
  tooth: number;
  sheen: number;
  aim: number;
  margin: number;
  sheenSharp: number;
  exposure: number;
  crush: number;
  differential: number;
  shadow: number;
  threshold: number;
  contrast: number;
  rayLength: number;
  diagonals: number;
  rayCut: number;
  spectral: number;
  bands: number;
  haze: number;
  beams: number;
  chroma: number;
  soft: number;
  softLod: number;
  rays: number;
  bloom: number;
};

// ---------------------------------------------------------------------------
// Artwork: the front (photo, border, caption), the back's ink, and the back's
// emboss plate (white = raised), softened for a rounded emboss profile.

function canvas(w: number, h: number, fill: string) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d")!;
  c.fillStyle = fill;
  c.fillRect(0, 0, w, h);
  return { cv, c };
}

function wrap(c: CanvasRenderingContext2D, text: string, maxW: number) {
  const lines: string[] = [];
  let line = "";
  for (const w of text.split(" ")) {
    const next = line ? `${line} ${w}` : w;
    if (c.measureText(next).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

async function buildTextures() {
  await Promise.all([
    document.fonts.load(`400 100px ${DISPLAY}`),
    document.fonts.load(`italic 400 100px ${DISPLAY}`),
    document.fonts.load(`400 30px ${SANS}`),
    document.fonts.load(`500 30px ${SANS}`),
    document.fonts.load(`400 20px ${MONO}`),
  ]).catch(() => undefined);
  const load = async (src: string) => {
    const im = new Image();
    im.src = src;
    try {
      await im.decode();
      return im;
    } catch {
      const fb = new Image();
      fb.src = PHOTO;
      await fb.decode();
      return fb;
    }
  };
  const imgs = await Promise.all(PLATES.map((p) => load(p.src)));

  const W = TEX_W;
  const H = TEX_H;

  // Fronts: each plate full bleed; the caption is set on the page itself,
  // underneath, as in an old astronomy book (inspiration/mysterious.png).
  const photo = { x: 0, y: 0, w: W, h: H };
  const fronts = imgs.map((im) => {
    const fr = canvas(W, H, "#000");
    // Trim a few percent: the scans carry a thin pale page edge.
    const trim = 0.035;
    const iw = im.width * (1 - 2 * trim);
    const ih = im.height * (1 - 2 * trim);
    const ia = iw / ih;
    const pa = W / H;
    const sw = ia > pa ? ih * pa : iw;
    const sh = ia > pa ? ih : iw / pa;
    fr.c.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, 0, 0, W, H);
    return fr.cv;
  });

  // Back: ink.
  const M = 90;
  const b = canvas(W, H, "#000");
  const c = b.c;
  c.fillStyle = "#fff"; // coverage; the shader supplies the ink color
  c.font = `400 58px ${DISPLAY}`;
  c.letterSpacing = "16px";
  c.fillText(BACK.heading, M, M + 60);
  // Stamp box.
  const sb = { w: 250, h: 300 };
  const sx = W - M - sb.w;
  const sy = M;
  c.strokeStyle = "#fff";
  c.lineWidth = 2.5;
  c.strokeRect(sx, sy, sb.w, sb.h);
  // Caption block.
  c.font = `400 22px ${MONO}`;
  c.letterSpacing = "3px";
  c.fillText(BACK.plate.toUpperCase(), M, 560);
  c.font = `400 70px ${DISPLAY}`;
  c.letterSpacing = "-1.5px";
  c.fillText(BACK.title, M - 3, 650);
  c.font = `400 32px ${SANS}`;
  c.letterSpacing = "0px";
  wrap(c, BACK.caption, 860).forEach((l, i) => c.fillText(l, M, 730 + i * 44));
  c.fillRect(M, 1000, W - 2 * M, 2);
  // Address lines.
  for (let i = 0; i < 4; i++) c.fillRect(W * 0.38, 1240 + i * 130, W - M - W * 0.38, 2);
  // Foot.
  c.font = `400 20px ${MONO}`;
  c.letterSpacing = "3px";
  c.fillText(BACK.footLeft.toUpperCase(), M, H - M);
  c.font = `italic 400 64px ${DISPLAY}`;
  c.letterSpacing = "0px";
  c.textAlign = "right";
  c.fillText(BACK.edition, W - M, H - M + 6);
  c.textAlign = "left";

  // Back: emboss plate. A round seal inside the stamp box: a ring, its legend
  // set around the circle, a four-point star at the center.
  const e = canvas(W, H, "#000");
  const pc = e.c;
  const cx = sx + sb.w / 2;
  const cy = sy + sb.h / 2;
  pc.strokeStyle = "#fff";
  pc.fillStyle = "#fff";
  pc.lineWidth = 7;
  pc.beginPath();
  pc.arc(cx, cy, 100, 0, Math.PI * 2);
  pc.stroke();
  pc.lineWidth = 3;
  pc.beginPath();
  pc.arc(cx, cy, 52, 0, Math.PI * 2);
  pc.stroke();
  pc.font = `500 21px ${SANS}`;
  pc.textAlign = "center";
  const chars = [...BACK.seal];
  chars.forEach((ch, i) => {
    const a = (i / chars.length) * Math.PI * 2 - Math.PI / 2;
    pc.save();
    pc.translate(cx + Math.cos(a) * 76, cy + Math.sin(a) * 76);
    pc.rotate(a + Math.PI / 2);
    pc.fillText(ch, 0, 7);
    pc.restore();
  });
  pc.beginPath();
  const star = (r: number, k: number) => {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * k;
      pc.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
  };
  star(36, 0.22);
  pc.closePath();
  pc.fill();

  // Downsample then upsample: a portable blur (canvas filter isn't universal).
  const small = canvas(W / 5, H / 5, "#000");
  small.c.imageSmoothingQuality = "high";
  small.c.drawImage(e.cv, 0, 0, W / 5, H / 5);
  const soft = canvas(W, H, "#000");
  soft.c.imageSmoothingQuality = "high";
  soft.c.drawImage(small.cv, 0, 0, W, H);

  const tex = (cv: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(cv);
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 8;
    return t;
  };
  // Photo area in uv (v up). The plates are full bleed, so the photo runs to
  // the card's edge with no inset (an inset left a lighter page band).
  const inset = 0;
  const photoUv = new THREE.Vector4(
    (photo.x + inset) / W,
    1 - (photo.y + photo.h - inset) / H,
    (photo.x + photo.w - inset) / W,
    1 - (photo.y + inset) / H
  );
  const fr = fronts.map((cv) => tex(cv));
  return { front: fr[0], fronts: fr, ink: tex(b.cv), soft: tex(soft.cv), photoUv };
}
type Textures = Awaited<ReturnType<typeof buildTextures>>;

// ---------------------------------------------------------------------------
// Shaders.

const CARD_VERT = /* glsl */ `
  varying vec3 vL;
  varying vec3 vLN;
  varying vec3 vW;
  varying vec3 vN;
  varying vec3 vT;
  varying vec3 vB;
  void main() {
    vL = position;
    vLN = normal;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    mat3 m = mat3(modelMatrix);
    vN = normalize(m * normal);
    vT = normalize(m * vec3(1.0, 0.0, 0.0));
    vB = normalize(m * vec3(0.0, 1.0, 0.0));
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

// Output is radiance: glints from the lamp go well above 1 so the star
// filter can find them.
const CARD_FRAG = /* glsl */ `
  uniform sampler2D uFront;
  uniform sampler2D uInk;
  uniform sampler2D uSoft;
  uniform vec4 uPhoto;
  uniform float uW;
  uniform vec2 uTexel;
  uniform vec3 uLight;
  uniform vec3 uCam;
  uniform float uAmbient;
  uniform float uGlint;
  uniform float uGlintWidth;
  uniform float uGrain;
  uniform float uStarHi;
  uniform float uEmboss;
  uniform float uTooth;
  uniform float uSheen;
  uniform float uExposure;
  uniform float uMono;
  uniform float uFade;
  uniform float uCrush;
  uniform float uDiff;
  uniform float uSheenSharp;
  varying vec3 vL;
  varying vec3 vLN;
  varying vec3 vW;
  varying vec3 vN;
  varying vec3 vT;
  varying vec3 vB;

  float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec2 hash2(vec2 p) {
    return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }

  void main() {
    vec3 ln = normalize(vLN);
    vec3 n = normalize(vN);
    vec3 T = normalize(vT);
    vec3 B = normalize(vB);
    vec3 v = normalize(uCam - vW);
    vec3 l = normalize(uLight - vW);
    vec3 h = normalize(l + v);
    // Wrap a little so the card doesn't go flat gray as it turns away.
    float wrapL = 0.15;

    vec3 col;
    if (ln.z > 0.5) {
      vec2 uv = vec2(vL.x / uW + 0.5, vL.y + 0.5);
      vec2 q = uv * vec2(uW, 1.0) * 700.0;
      vec2 tooth = vec2(vnoise(q), vnoise(q + 31.7)) - 0.5;
      vec3 nm = normalize(n + (T * tooth.x + B * tooth.y) * uTooth);
      vec3 img = texture2D(uFront, uv).rgb;
      float inPhoto = step(uPhoto.x, uv.x) * step(uv.x, uPhoto.z) * step(uPhoto.y, uv.y) * step(uv.y, uPhoto.w);
      float d = max((dot(nm, l) + wrapL) / (1.0 + wrapL), 0.0);
      // The book page around the plate: matte paper and ink, lit as is.
      vec3 page = img * (uAmbient + (1.0 - uAmbient) * d) * 0.82;
      // A silver print: monochrome, faintly warm.
      img = mix(img, vec3(lum(img)) * vec3(1.0, 0.97, 0.92), uMono);
      // Printed almost black: tones crushed down, so head-on only the faintest
      // trace of the planet and the brightest stars remain.
      vec3 printed = pow(img, vec3(uCrush)) * uExposure;
      col = printed * (uAmbient + (1.0 - uAmbient) * d);
      // The lamp's sheen on the gloss, a soft broad lobe. Gloss differential:
      // heavier ink (the dark sky) is glossier than lighter areas (the
      // planet), so within the sheen the planet shows as a shadow.
      float inkL = smoothstep(0.02, 0.55, lum(img));
      float gloss = mix(1.0, 1.0 - inkL, uDiff);
      float nh = max(dot(nm, h), 0.0);
      col += vec3(0.86, 0.85, 0.83) * uSheen * gloss * pow(nh, uSheenSharp);
      col = mix(page, col, inPhoto);

      // Spot gloss on the stars only: small, near-white points brighter than
      // a dark surround (so the bright limb and the border stay matte). The
      // gloss film has a faint grain of tiny facets, so the stars flash one
      // by one as the card passes the angle instead of lighting as a sheet.
      float L = lum(img);
      float around = lum(textureLod(uFront, uv, 4.0).rgb);
      float star = inPhoto
                 * smoothstep(uStarHi, 1.0, min(img.r, min(img.g, img.b)))
                 * smoothstep(0.04, 0.16, L - around)
                 * (1.0 - smoothstep(0.22, 0.42, around));
      vec2 cell = floor(q * 1.3);
      vec2 jit = (hash2(cell) - 0.5) * uGrain;
      vec3 nf = normalize(n + T * jit.x + B * jit.y);
      float align = pow(max(dot(nf, h), 0.0), uGlintWidth);
      col += vec3(1.0, 0.96, 0.9) * star * align * uGlint;
    } else if (ln.z < -0.5) {
      // Back: inked type and lines, and a blind-embossed seal with no ink. It
      // reads only through how its slopes take the light, so it all but
      // disappears head-on and stands up in raking light.
      vec2 uv = vec2(0.5 - vL.x / uW, vL.y + 0.5);
      float inkAmt = texture2D(uInk, uv).r;
      float gx = texture2D(uSoft, uv + vec2(uTexel.x, 0.0)).r - texture2D(uSoft, uv - vec2(uTexel.x, 0.0)).r;
      float gy = texture2D(uSoft, uv + vec2(0.0, uTexel.y)).r - texture2D(uSoft, uv - vec2(0.0, uTexel.y)).r;
      vec2 q = uv * vec2(uW, 1.0) * 700.0;
      vec2 tooth = vec2(vnoise(q), vnoise(q + 31.7)) - 0.5;
      // Back face: u runs against the card's local x.
      vec3 nb = normalize(n - (-T * gx + B * gy) * uEmboss + (-T * tooth.x + B * tooth.y) * uTooth);
      float d = max((dot(nb, l) + wrapL) / (1.0 + wrapL), 0.0);
      vec3 paper = vec3(0.93, 0.915, 0.885);
      vec3 inkCol = vec3(0.12, 0.11, 0.1);
      col = mix(paper, inkCol, inkAmt) * (uAmbient + (1.0 - uAmbient) * d);
      col += uSheen * pow(max(dot(nb, h), 0.0), 18.0);
    } else {
      // The edge: the print wraps over it, so it carries the plate's own
      // nearest edge color, printed the same way, a touch darker.
      float d = max((dot(n, l) + wrapL) / (1.0 + wrapL), 0.0);
      vec2 euv = clamp(vec2(vL.x / uW + 0.5, vL.y + 0.5), 0.002, 0.998);
      vec3 eimg = textureLod(uFront, euv, 2.0).rgb;
      eimg = mix(eimg, vec3(lum(eimg)) * vec3(1.0, 0.97, 0.92), uMono);
      col = pow(eimg, vec3(uCrush)) * uExposure * 0.8 * (uAmbient + (1.0 - uAmbient) * d);
    }
    // Between plates the room goes dark (the lamp is covered).
    gl_FragColor = vec4(col * uFade, 1.0);
  }
`;

// Soft shadow on the table under the card, offset from the light.
const SHADOW_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const SHADOW_FRAG = /* glsl */ `
  uniform vec2 uSize;
  uniform float uSoft;
  uniform float uAmt;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * (uSize + 2.0 * uSoft);
    // Rounded rectangle, matching the card's corners.
    float rad = uSize.y * 0.022;
    vec2 q = abs(p) - uSize * 0.5 + rad;
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rad;
    float a = (1.0 - smoothstep(-uSoft * 0.4, uSoft, d)) * uAmt;
    gl_FragColor = vec4(0.16, 0.13, 0.1, a);
  }
`;

const FULLSCREEN_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Star filter, as in the other Glint sketches: highlights above the
// threshold; local peaks that stand out throw rays.
const HIGHLIGHT_FRAG = /* glsl */ `
  uniform sampler2D uScene;
  uniform vec2 uTexel;
  uniform float uThreshold;
  uniform float uContrast;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(uScene, vUv).rgb;
    float L = dot(c, vec3(0.299, 0.587, 0.114));
    float hi = max(L - uThreshold, 0.0);
    float around = 0.0;
    float peak = 0.0;
    for (int k = 0; k < 8; k++) {
      float a = float(k) * 0.7854;
      vec3 q = texture2D(uScene, vUv + vec2(cos(a), sin(a)) * uTexel * 3.0).rgb;
      float ql = dot(q, vec3(0.299, 0.587, 0.114));
      around += ql;
      peak = max(peak, ql);
    }
    around /= 8.0;
    float pt = hi * smoothstep(uContrast, uContrast + 0.2, L - around) * step(peak, L + 0.001);
    gl_FragColor = vec4(hi, pt, 0.0, 1.0);
  }
`;

// A vintage eight-point star filter: long, thin rays on the cross and both
// diagonals, each beaded with color along its length (the diffraction a
// filter's etched grid adds: the spectrum repeats outward along a ray).
const RAY_FRAG = /* glsl */ `
  uniform sampler2D uHigh;
  uniform vec2 uV;
  uniform vec2 uH;
  uniform vec2 uD1;
  uniform vec2 uD2;
  uniform float uLod;
  uniform float uDiag;
  uniform float uSpectral;
  uniform float uBands;
  varying vec2 vUv;
  uniform float uCut;
  // Only strong flashes throw rays; faint ones just bloom.
  float s(vec2 o) { return max(textureLod(uHigh, vUv + o, uLod).g - uCut, 0.0); }
  vec3 spectrum(float x) { return 0.5 + 0.5 * cos(6.2832 * (x + vec3(0.0, 0.33, 0.67))); }
  void main() {
    vec3 acc = vec3(0.0);
    float comp = exp2(uLod * 0.9);
    for (int k = 1; k <= 72; k++) {
      float t = float(k) / 72.0;
      // max(): t can round a hair past 1.0 and pow() of a negative is NaN.
      float w = pow(max(1.0 - t, 0.0), 1.8) * comp;
      // Color beads outward from the core; white near it.
      vec3 tint = mix(vec3(1.0), spectrum(t * uBands), uSpectral * smoothstep(0.04, 0.2, t));
      float cross = s(uV * t) + s(-uV * t) + 0.9 * (s(uH * t) + s(-uH * t));
      float diag = s(uD1 * t) + s(-uD1 * t) + s(uD2 * t) + s(-uD2 * t);
      acc += w * tint * (cross + uDiag * diag);
    }
    gl_FragColor = vec4(acc * 0.12, 1.0);
  }
`;

// Vintage finish: a warm core, a broad low-contrast veil that lifts the
// dark around bright glints, and soft wide beams (the rays, much blurred).
const FINAL_FRAG = /* glsl */ `
  uniform sampler2D uScene;
  uniform sampler2D uHigh;
  uniform sampler2D uRays;
  uniform float uRaysAmt;
  uniform float uBloom;
  uniform float uHaze;
  uniform float uBeams;
  uniform vec2 uRayTexel;
  uniform float uChroma;
  uniform float uSoft;
  uniform float uSoftLod;
  varying vec2 vUv;
  vec3 shoulder(vec3 c) {
    vec3 over = max(c - 0.85, 0.0);
    return min(c, vec3(0.85)) + 0.15 * (1.0 - exp(-over / 0.15));
  }
  void main() {
    vec3 c = shoulder(texture2D(uScene, vUv).rgb);
    vec4 b1 = textureLod(uHigh, vUv, 2.0);
    vec4 b2 = textureLod(uHigh, vUv, 4.0);
    vec4 b3 = textureLod(uHigh, vUv, 5.0);
    // A wide, soft bloom: old glass scatters more around a bright point.
    float bloom = (0.4 * b1.r + b1.g) + 0.6 * (0.4 * b2.r + b2.g) + 0.5 * (0.3 * b3.r + b3.g);
    float veil = textureLod(uHigh, vUv, 6.0).g + 0.5 * textureLod(uHigh, vUv, 7.0).g;
    // Refracted rays: a blurred copy whose red and blue are displaced apart
    // (as light splits through an old filter), mixed over the sharp rays.
    vec2 o = uRayTexel * uChroma;
    vec3 refr = vec3(
      textureLod(uRays, vUv + o, uSoftLod).r,
      textureLod(uRays, vUv, uSoftLod).g,
      textureLod(uRays, vUv - o, uSoftLod).b
    ) * 1.25;
    vec3 rays = mix(texture2D(uRays, vUv).rgb, refr, uSoft);
    vec3 beams = textureLod(uRays, vUv, 3.5).rgb;
    vec3 add = vec3(1.0, 0.84, 0.72) * bloom * uBloom
             + rays * uRaysAmt
             + vec3(1.0, 0.9, 0.82) * beams * uBeams
             + vec3(1.0, 0.8, 0.7) * veil * uHaze;
    c += 1.0 - exp(-add);
    gl_FragColor = vec4(min(c, vec3(1.0)), 1.0);
  }
`;

type Pass = { scene: THREE.Scene; material: THREE.ShaderMaterial };
function makePass(frag: string, uniforms: Record<string, THREE.IUniform>): Pass {
  const material = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: frag,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  return { scene, material };
}

// Card outline in card heights: a rectangle with barely rounded corners.
function cardGeometry() {
  const w = CARD_W / 2;
  const hgt = 0.5;
  const r = 0.022; // rounded corners, like an old print
  const s = new THREE.Shape();
  s.moveTo(-w + r, -hgt);
  s.lineTo(w - r, -hgt);
  s.quadraticCurveTo(w, -hgt, w, -hgt + r);
  s.lineTo(w, hgt - r);
  s.quadraticCurveTo(w, hgt, w - r, hgt);
  s.lineTo(-w + r, hgt);
  s.quadraticCurveTo(-w, hgt, -w, hgt - r);
  s.lineTo(-w, -hgt + r);
  s.quadraticCurveTo(-w, -hgt, -w + r, -hgt);
  const g = new THREE.ExtrudeGeometry(s, { depth: CARD_T, bevelEnabled: false, curveSegments: 6 });
  g.translate(0, 0, -CARD_T / 2);
  return g;
}

// All GPU and motion state, built once. Kept outside the component: the
// render loop and the pointer handlers mutate it.
function createPipeline(tx: Textures) {
  const half = { type: THREE.HalfFloatType };
  const sceneRT = new THREE.WebGLRenderTarget(1, 1, { ...half, minFilter: THREE.LinearFilter, samples: 4 });
  const highRT = new THREE.WebGLRenderTarget(1, 1, {
    ...half,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  // Mipmapped: the final pass reads it blurred for the soft beams.
  const rayRT = new THREE.WebGLRenderTarget(1, 1, {
    ...half,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });

  const cardMat = new THREE.ShaderMaterial({
    vertexShader: CARD_VERT,
    fragmentShader: CARD_FRAG,
    // In the transparent list with the shadow so renderOrder decides.
    transparent: true,
    uniforms: {
      uFront: { value: tx.front },
      uInk: { value: tx.ink },
      uSoft: { value: tx.soft },
      uPhoto: { value: tx.photoUv },
      uW: { value: CARD_W },
      uTexel: { value: new THREE.Vector2(2 / TEX_W, 2 / TEX_H) },
      uLight: { value: new THREE.Vector3() },
      uCam: { value: new THREE.Vector3() },
      uAmbient: { value: 0.55 },
      uGlint: { value: 30 },
      uGlintWidth: { value: 400 },
      uGrain: { value: 0.22 },
      uStarHi: { value: 0.28 },
      uEmboss: { value: 1.2 },
      uTooth: { value: 0.04 },
      uSheen: { value: 0.35 },
      uExposure: { value: 0.12 },
      uMono: { value: PLATES[0].mono },
      uFade: { value: 1 },
      uCrush: { value: 1.4 },
      uDiff: { value: 0.85 },
      uSheenSharp: { value: 40 },
    },
  });
  const card = new THREE.Mesh(cardGeometry(), cardMat);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      vertexShader: SHADOW_VERT,
      fragmentShader: SHADOW_FRAG,
      transparent: true,
      depthWrite: false,
      // Drawn first and never over the card: a tilted card dips behind the
      // shadow's plane, which would otherwise cut a hard line across it.
      depthTest: false,
      uniforms: { uSize: { value: new THREE.Vector2(1, 1) }, uSoft: { value: 40 }, uAmt: { value: 0.3 } },
    })
  );
  shadow.renderOrder = -1;
  const world = new THREE.Scene();
  world.add(shadow, card);

  const high = makePass(HIGHLIGHT_FRAG, {
    uScene: { value: sceneRT.texture },
    uTexel: { value: new THREE.Vector2(1, 1) },
    uThreshold: { value: 1.1 },
    uContrast: { value: 0.15 },
  });
  const ray = makePass(RAY_FRAG, {
    uHigh: { value: highRT.texture },
    uV: { value: new THREE.Vector2(0, 0.1) },
    uH: { value: new THREE.Vector2(0.06, 0) },
    uD1: { value: new THREE.Vector2() },
    uD2: { value: new THREE.Vector2() },
    uDiag: { value: 0.65 },
    uCut: { value: 0.3 },
    uSpectral: { value: 0.6 },
    uBands: { value: 3.5 },
    uLod: { value: 0 },
  });
  const final = makePass(FINAL_FRAG, {
    uScene: { value: sceneRT.texture },
    uHigh: { value: highRT.texture },
    uRays: { value: rayRT.texture },
    uRaysAmt: { value: 1 },
    uBloom: { value: 0.7 },
    uHaze: { value: 0.35 },
    uBeams: { value: 0.25 },
    uRayTexel: { value: new THREE.Vector2(1, 1) },
    uChroma: { value: 3 },
    uSoft: { value: 0.7 },
    uSoftLod: { value: 1.3 },
  });
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // Motion. Position springs toward the pointer while held and home after;
  // tilt springs toward the pointer and the card's own speed; turn springs
  // toward the facing (0 front, PI back).
  const m = {
    x: 0, y: 0, vx: 0, vy: 0,
    rx: 0, ry: 0, rvx: 0, rvy: 0,
    turn: 0, tv: 0, face: 0,
    px: 0, py: 0, over: false,
    // Plates: the one shown, the one asked for, and the lamp's fade.
    plate: 0, want: 0, fade: 1,
  };
  const drag = { active: false, moved: false, x0: 0, y0: 0, offX: 0, offY: 0, side: 1 };
  const caster = new THREE.Raycaster();
  const fronts = tx.fronts;
  const on = { click: () => {} };
  return { sceneRT, highRT, rayRT, card, cardMat, shadow, world, high, ray, final, flat, m, drag, caster, fronts, on };
}
type Pipeline = ReturnType<typeof createPipeline>;

function disposePipeline(pl: Pipeline) {
  [pl.sceneRT, pl.highRT, pl.rayRT].forEach((r) => r.dispose());
  [pl.high, pl.ray, pl.final].forEach((x) => x.material.dispose());
  pl.card.geometry.dispose();
  pl.cardMat.dispose();
  (pl.shadow.material as THREE.ShaderMaterial).dispose();
}

function resizePipeline(pl: Pipeline, w: number, h: number) {
  pl.sceneRT.setSize(w, h);
  pl.highRT.setSize(Math.round(w / 2), Math.round(h / 2));
  pl.rayRT.setSize(Math.round(w / 2), Math.round(h / 2));
  pl.high.material.uniforms.uTexel.value.set(1 / w, 1 / h);
}

// ---- Pointer and keys ------------------------------------------------------

function toWorld(e: PointerEvent, el: HTMLElement) {
  const r = el.getBoundingClientRect();
  return { x: e.clientX - r.left - r.width / 2, y: r.height / 2 - (e.clientY - r.top) };
}

function hitCard(pl: Pipeline, camera: THREE.Camera, e: PointerEvent, el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  pl.caster.setFromCamera(ndc, camera);
  const hits = pl.caster.intersectObject(pl.card);
  return hits.length ? pl.card.worldToLocal(hits[0].point.clone()) : null;
}

function onDown(pl: Pipeline, camera: THREE.Camera, e: PointerEvent, el: HTMLElement) {
  const hit = hitCard(pl, camera, e, el);
  if (!hit) return;
  const w = toWorld(e, el);
  const d = pl.drag;
  d.active = true;
  d.moved = false;
  d.x0 = w.x;
  d.y0 = w.y;
  d.offX = w.x - pl.m.x;
  d.offY = w.y - pl.m.y;
  // Which side was pressed, as seen on screen, sets the turn direction.
  d.side = w.x >= pl.m.x ? 1 : -1;
  el.setPointerCapture(e.pointerId);
  el.style.cursor = "pointer";
}

function onMove(pl: Pipeline, camera: THREE.Camera, e: PointerEvent, el: HTMLElement) {
  const w = toWorld(e, el);
  pl.m.px = w.x;
  pl.m.py = w.y;
  pl.m.over = true;
  const d = pl.drag;
  if (!d.active) {
    el.style.cursor = "default";
    return;
  }
  if (Math.hypot(w.x - d.x0, w.y - d.y0) > 5) d.moved = true;
}

function onUp(pl: Pipeline, e: PointerEvent, el: HTMLElement) {
  const d = pl.drag;
  if (!d.active) return;
  d.active = false;
  el.style.cursor = "pointer";
  if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
  // A click changes the plate, like advancing a slide.
  if (!d.moved) pl.on.click();
}

function onClickPlate(pl: Pipeline, fn: () => void) {
  pl.on.click = fn;
}

function askPlate(pl: Pipeline, i: number) {
  pl.m.want = ((i % PLATES.length) + PLATES.length) % PLATES.length;
}

function onLeave(pl: Pipeline) {
  pl.m.over = false;
}


// Dev only: lets the capture script set an exact pose.
function exposeForCapture(pl: Pipeline) {
  if (process.env.NODE_ENV !== "development") return;
  (window as unknown as { __glintBlackPrint?: Pipeline["m"] }).__glintBlackPrint = pl.m;
}

// ---- Frame -----------------------------------------------------------------

function renderFrame(
  pl: Pipeline,
  renderer: THREE.WebGLRenderer,
  camera: THREE.PerspectiveCamera,
  p: Tuning,
  dt: number,
  vh: number,
  aspect: number,
  reduced: boolean
) {
  const H = vh * p.cardHeight;
  const W = H * CARD_W;
  const m = pl.m;
  const deg = Math.PI / 180;

  // Aim: tilt the print so the lamp's reflection lands under the pointer, the
  // way you'd angle a real print until the glare falls where you're looking.
  // At pointer point P the mirror condition needs the surface normal to be the
  // half vector between the directions to the lamp and to the eye. With the
  // XYZ rotation, the face normal is (sin ry, -cos ry sin rx, cos ry cos rx),
  // so ry = asin(h.x), rx = asin(-h.y / cos ry). Off the page: lie flat.
  const tx = 0;
  const ty = 0;
  let trx = 0;
  let try_ = 0;
  // Only while the pointer is on the print (with a small margin, so reaching
  // for a corner doesn't slip off it); otherwise the print springs back flat.
  const cx = 0;
  const cy = LIFT * vh;
  const onPrint =
    m.over && Math.abs(m.px - cx) <= W / 2 + p.margin && Math.abs(m.py - cy) <= H / 2 + p.margin;
  if (onPrint) {
    const px = Math.max(cx - W * 0.6, Math.min(cx + W * 0.6, m.px));
    const py = Math.max(cy - H * 0.6, Math.min(cy + H * 0.6, m.py));
    const P = new THREE.Vector3(px, py, 0);
    const toL = new THREE.Vector3(p.lightX * vh, p.lightY * vh, p.lightZ * vh).sub(P).normalize();
    const toE = camera.position.clone().sub(P).normalize();
    const hv = toL.add(toE).normalize();
    const ry = Math.asin(Math.max(-1, Math.min(1, hv.x)));
    const rx = Math.asin(Math.max(-1, Math.min(1, -hv.y / Math.max(1e-3, Math.cos(ry)))));
    const lim = p.maxTilt * deg;
    trx = Math.max(-lim, Math.min(lim, rx * p.aim));
    try_ = Math.max(-lim, Math.min(lim, ry * p.aim));
  }

  if (reduced) {
    m.x = tx;
    m.y = ty;
    m.vx = m.vy = 0;
    m.rx = trx;
    m.ry = try_;
    m.turn = m.face;
  } else {
    const n = 4;
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      m.vx += (p.follow * (tx - m.x) - p.followDamp * m.vx) * h;
      m.vy += (p.follow * (ty - m.y) - p.followDamp * m.vy) * h;
      m.x += m.vx * h;
      m.y += m.vy * h;
      m.rvx += (p.stiffness * (trx - m.rx) - p.damping * m.rvx) * h;
      m.rvy += (p.stiffness * (try_ - m.ry) - p.damping * m.rvy) * h;
      m.rx += m.rvx * h;
      m.ry += m.rvy * h;
      m.tv += (p.flipStiffness * (m.face - m.turn) - p.flipDamping * m.tv) * h;
      m.turn += m.tv * h;
    }
  }

  // Tilt is applied in screen space after the turn, so the near edge dips
  // the same way whichever face is up.
  pl.card.position.set(m.x, m.y + LIFT * vh, 0);
  pl.card.rotation.set(m.rx, m.ry + m.turn, 0, "XYZ");

  // Plates: fade to dark, swap the print, fade back up.
  if (m.want !== m.plate) {
    m.fade = reduced ? 0 : Math.max(0, m.fade - dt / FADE);
    if (m.fade === 0) {
      m.plate = m.want;
      (pl.card.material as THREE.ShaderMaterial).uniforms.uFront.value = pl.fronts[m.plate];
      (pl.card.material as THREE.ShaderMaterial).uniforms.uMono.value = PLATES[m.plate].mono;
    }
  } else {
    m.fade = reduced ? 1 : Math.min(1, m.fade + dt / FADE);
  }
  pl.card.scale.setScalar(H);

  const lx = p.lightX * vh;
  const ly = p.lightY * vh;
  const lz = p.lightZ * vh;
  const u = pl.cardMat.uniforms;
  u.uFade.value = m.fade * m.fade * (3 - 2 * m.fade);
  u.uLight.value.set(lx, ly, lz);
  u.uCam.value.copy(camera.position);
  u.uAmbient.value = p.ambient;
  u.uGlint.value = p.glint;
  u.uGlintWidth.value = p.glintWidth;
  u.uGrain.value = p.grain;
  u.uStarHi.value = p.starHi;
  u.uEmboss.value = p.emboss;
  u.uTooth.value = p.tooth;
  u.uSheen.value = p.sheen;
  u.uExposure.value = p.exposure;
  u.uCrush.value = p.crush;
  u.uDiff.value = p.differential;
  u.uSheenSharp.value = p.sheenSharp;

  // Shadow: on the table behind the card, pushed away from the light and
  // spreading as the card lifts on one side or turns.
  const lift = Math.abs(m.rx) + Math.abs(Math.sin(m.ry + m.turn)) * 0.6;
  const narrow = Math.abs(Math.cos(m.ry + m.turn));
  pl.shadow.position.set(m.x - p.lightX * 30 + m.ry * 60, m.y + LIFT * vh - p.lightY * 30 - m.rx * 60, -40);
  const sw = W * Math.max(0.15, narrow);
  pl.shadow.scale.set(sw + 80 + lift * 200, H + 80 + lift * 200, 1);
  const su = (pl.shadow.material as THREE.ShaderMaterial).uniforms;
  su.uSize.value.set(sw, H);
  su.uSoft.value = 30 + lift * 120;
  su.uAmt.value = p.shadow;

  const ru = pl.ray.material.uniforms;
  ru.uV.value.set(0, p.rayLength);
  ru.uH.value.set((p.rayLength * 0.9) / aspect, 0);
  // Diagonals at 45 degrees on screen, a little shorter.
  const dl = p.rayLength * 0.62;
  ru.uD1.value.set(dl / aspect, dl);
  ru.uD2.value.set(dl / aspect, -dl);
  ru.uDiag.value = p.diagonals;
  ru.uCut.value = p.rayCut;
  ru.uSpectral.value = p.spectral;
  ru.uBands.value = p.bands;
  ru.uLod.value = Math.max(0, Math.log2((p.rayLength * pl.rayRT.height) / 72 / 1.1));
  pl.high.material.uniforms.uThreshold.value = p.threshold;
  pl.high.material.uniforms.uContrast.value = p.contrast;
  pl.final.material.uniforms.uRaysAmt.value = p.rays;
  pl.final.material.uniforms.uBloom.value = p.bloom;
  pl.final.material.uniforms.uHaze.value = p.haze;
  pl.final.material.uniforms.uBeams.value = p.beams;
  const fu = pl.final.material.uniforms;
  fu.uRayTexel.value.set(1 / pl.rayRT.width, 1 / pl.rayRT.height);
  fu.uChroma.value = p.chroma;
  fu.uSoft.value = p.soft;
  fu.uSoftLod.value = p.softLod;

  const prev = renderer.getRenderTarget();
  renderer.setClearColor(new THREE.Color(...BG), 1);
  renderer.setRenderTarget(pl.sceneRT);
  renderer.clear();
  renderer.render(pl.world, camera);
  renderer.setRenderTarget(pl.highRT);
  renderer.render(pl.high.scene, pl.flat);
  renderer.setRenderTarget(pl.rayRT);
  renderer.render(pl.ray.scene, pl.flat);
  renderer.setRenderTarget(prev);
  renderer.render(pl.final.scene, pl.flat);
}

function Scene({ tx, t, reduced, plate, onPick }: { tx: Textures; t: Tuning; reduced: boolean; plate: number; onPick: (i: number) => void }) {
  const { size, gl, camera } = useThree();
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  const pl = useMemo(() => createPipeline(tx), [tx]);
  useEffect(() => {
    exposeForCapture(pl);
    return () => disposePipeline(pl);
  }, [pl]);
  useEffect(() => {
    askPlate(pl, plate);
    onClickPlate(pl, () => onPick(plate + 1));
  }, [pl, plate, onPick]);
  useEffect(() => {
    const dpr = gl.getPixelRatio();
    resizePipeline(pl, Math.max(1, Math.round(size.width * dpr)), Math.max(1, Math.round(size.height * dpr)));
  }, [size, gl, pl]);

  useEffect(() => {
    const el = gl.domElement;
    const down = (e: PointerEvent) => onDown(pl, camera, e, el);
    const move = (e: PointerEvent) => onMove(pl, camera, e, el);
    const up = (e: PointerEvent) => onUp(pl, e, el);
    const leave = () => onLeave(pl);
    // Keyboard: arrows tilt in steps, F / Space / Enter turns it over,
    // Escape lays it flat.
    const key = (e: KeyboardEvent) => {
      const m = pl.m;
      const r = tRef.current.cardHeight * window.innerHeight * 0.75;
      const step = r * 0.25;
      if (e.key.startsWith("Arrow")) {
        if (!m.over) {
          m.px = m.x;
          m.py = m.y;
          m.over = true;
        }
        if (e.key === "ArrowLeft") m.px -= step;
        else if (e.key === "ArrowRight") m.px += step;
        else if (e.key === "ArrowUp") m.py += step;
        else m.py -= step;
      } else if (e.key === "Escape") m.over = false;
      else return;
      e.preventDefault();
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", leave);
    window.addEventListener("keydown", key);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", leave);
      window.removeEventListener("keydown", key);
    };
  }, [gl, camera, pl]);

  useFrame(({ gl: renderer }, delta) => {
    // Camera placed so z = 0 maps 1 unit to 1 CSS px.
    const cam = camera as THREE.PerspectiveCamera;
    const dist = size.height / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    if (Math.abs(cam.position.z - dist) > 0.5) {
      cam.position.set(0, 0, dist);
      cam.updateProjectionMatrix();
    }
    renderFrame(pl, renderer, cam, tRef.current, Math.min(delta, 1 / 30), size.height, size.width / size.height, reduced);
  }, 1);

  return null;
}

const LABEL: React.CSSProperties = {
  fontFamily: MONO,
  fontWeight: 400,
  fontSize: 8,
  letterSpacing: "0.12em",
  textTransform: "uppercase",
  color: INK,
  pointerEvents: "none",
  display: "flex",
  flexDirection: "column",
  gap: 4,
  zIndex: 2,
};
const LABEL_P: React.CSSProperties = { margin: 0, whiteSpace: "nowrap" };

function BlackPrintContent() {
  const t = useTuning({
    cardHeight: { value: 0.58, min: 0.3, max: 0.9, step: 0.01 },
    maxTilt: { value: 36, min: 4, max: 60, step: 0.5 },
    aim: { value: 1, min: 0, max: 1.5, step: 0.01 },
    margin: { value: 24, min: 0, max: 120, step: 1 },
    stiffness: { value: 140, min: 20, max: 600, step: 5 },
    damping: { value: 15, min: 2, max: 60, step: 0.5 },
    follow: { value: 220, min: 20, max: 800, step: 5 },
    followDamp: { value: 24, min: 2, max: 80, step: 0.5 },
    lift: { value: 1, min: 0, max: 4, step: 0.05 },
    flipStiffness: { value: 90, min: 10, max: 400, step: 5 },
    flipDamping: { value: 13, min: 2, max: 60, step: 0.5 },
    lightX: { value: -0.6, min: -2, max: 2, step: 0.01 },
    lightY: { value: 0.9, min: -1, max: 2, step: 0.01 },
    lightZ: { value: 1.2, min: 0.2, max: 3, step: 0.01 },
    ambient: { value: 0.55, min: 0, max: 1, step: 0.01 },
    glint: { value: 45, min: 0, max: 80, step: 0.5 },
    glintWidth: { value: 600, min: 30, max: 4000, step: 10 },
    grain: { value: 0.12, min: 0, max: 0.4, step: 0.002 },
    starHi: { value: 0.28, min: 0, max: 0.95, step: 0.01 },
    emboss: { value: 1.2, min: 0, max: 6, step: 0.05 },
    tooth: { value: 0.04, min: 0, max: 0.3, step: 0.005 },
    sheen: { value: 0.5, min: 0, max: 2, step: 0.005 },
    sheenSharp: { value: 120, min: 4, max: 800, step: 1 },
    exposure: { value: 0.82, min: 0.01, max: 1.2, step: 0.005 },
    crush: { value: 1.12, min: 0.5, max: 3, step: 0.01 },
    differential: { value: 0.85, min: 0, max: 1, step: 0.01 },
    shadow: { value: 0.22, min: 0, max: 0.8, step: 0.01 },
    threshold: { value: 1.1, min: 0.5, max: 4, step: 0.01 },
    contrast: { value: 0.15, min: 0, max: 1, step: 0.01 },
    rayLength: { value: 0.14, min: 0.01, max: 0.5, step: 0.005 },
    diagonals: { value: 0.65, min: 0, max: 1.5, step: 0.01 },
    rayCut: { value: 0.3, min: 0, max: 2, step: 0.01 },
    spectral: { value: 0.85, min: 0, max: 1, step: 0.01 },
    bands: { value: 3.5, min: 0.5, max: 12, step: 0.1 },
    haze: { value: 0.9, min: 0, max: 3, step: 0.01 },
    beams: { value: 0.35, min: 0, max: 3, step: 0.01 },
    chroma: { value: 1.6, min: 0, max: 12, step: 0.1 },
    soft: { value: 0.8, min: 0, max: 1, step: 0.01 },
    softLod: { value: 2, min: 0, max: 4, step: 0.05 },
    rays: { value: 1.9, min: 0, max: 4, step: 0.01 },
    bloom: { value: 0.9, min: 0, max: 3, step: 0.01 },
  });

  const [plate, setPlate] = useState(0);
  const pick = useCallback((i: number) => setPlate(((i % PLATES.length) + PLATES.length) % PLATES.length), []);
  useEffect(() => {
    // Enter / Space or Page keys move through the set.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " " || e.key === "PageDown") pick(plate + 1);
      else if (e.key === "PageUp") pick(plate - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [plate, pick]);
  const [tx, setTx] = useState<Textures | null>(null);
  useEffect(() => {
    let live = true;
    let made: Textures | null = null;
    const free = (r: Textures) => [...r.fronts, r.ink, r.soft].forEach((x) => x.dispose());
    buildTextures().then((r) => {
      made = r;
      if (live) setTx(r);
      else free(r);
    });
    return () => {
      live = false;
      if (made) free(made);
    };
  }, []);

  // Title size: set so OBSERVABLE spans exactly the print's width. Measured
  // in the real face once it has loaded, and again on resize.
  const [titleSize, setTitleSize] = useState(64);
  useEffect(() => {
    const measure = () => {
      const c = document.createElement("canvas").getContext("2d");
      if (!c) return;
      c.font = `700 100px ${TITLE}`;
      c.letterSpacing = "0px";
      const at100 = c.measureText("OBSERVABLE").width;
      const printW = t.cardHeight * CARD_W * window.innerHeight;
      setTitleSize((printW / at100) * 100);
    };
    document.fonts.load(`700 100px ${TITLE}`).then(measure, measure);
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [t.cardHeight]);

  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return (
    <div
      tabIndex={0}
      aria-label="Glint, Black Print: a space photograph printed almost black, alone in a dark room. Move the pointer or use the arrow keys to tilt it through the lamp's light: in the sheen the planet surfaces as a shadow, and the stars flash."
      style={{ position: "relative", width: "100vw", height: "100vh", overflow: "hidden", background: PAGE_CSS, outline: "none" }}
    >
      <Canvas linear flat camera={{ fov: 30, position: [0, 0, 1000], near: 1, far: 20000 }} gl={{ antialias: true }} dpr={[1, 2]} style={{ position: "absolute", inset: 0 }}>
        {tx && <Scene tx={tx} t={t} reduced={reduced} plate={plate} onPick={pick} />}
      </Canvas>

      <div style={{ ...LABEL, position: "absolute", top: 28, right: 32, textAlign: "right" }}>
        <p style={{ ...LABEL_P, opacity: 0.75 }}>Optics 001</p>
        <p style={{ ...LABEL_P, opacity: 0.45 }}>Focus · Sharp / Soft</p>
      </div>
      {/* Old paper: a fine mottled grain over the whole page, as in a scan of
          an old book. Over the print too, faintly, since it's printed on it. */}
      <svg aria-hidden style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", mixBlendMode: "multiply", opacity: 0.32 }}>
        <filter id="bp-paper">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" stitchTiles="stitch" />
          <feColorMatrix type="matrix" values="0 0 0 0 0.62  0 0 0 0 0.58  0 0 0 0 0.5  0 0 0 0.9 0" />
        </filter>
        <filter id="bp-mottle">
          <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="2" seed="4" />
          <feColorMatrix type="matrix" values="0 0 0 0 0.7  0 0 0 0 0.64  0 0 0 0 0.52  0 0 0 0.35 0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#bp-paper)" />
        <rect width="100%" height="100%" filter="url(#bp-mottle)" />
      </svg>

      {/* Windsor Bold, for the title only, so declared here rather than in
          globals.css. A 1991 Digital Typeface Corp. digitization of the 1905
          Stephenson Blake face, from a free-font site: check its license
          before this ships publicly. */}
      <style>{`@font-face { font-family: 'Windsor'; src: url('/fonts/Windsor-Bold.ttf') format('truetype'); font-weight: 700; font-style: normal; font-display: block; }`}</style>

      {/* The title, set on the page above the print. */}
      <h1
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: `calc(50% + ${(t.cardHeight * 50 + LIFT * 100).toFixed(2)}vh + 18px)`,
          margin: 0,
          textAlign: "center",
          fontFamily: TITLE,
          fontWeight: 700,
          fontSize: titleSize,
          lineHeight: 1,
          letterSpacing: 0,
          color: TITLE_INK,
        }}
      >
        OBSERVABLE
      </h1>

      {/* The caption, set on the page under the print. It stays put while the
          print tilts, as text on a page would. */}
      <div
        style={{
          position: "absolute",
          top: `calc(50% + ${(t.cardHeight * 50 - LIFT * 100).toFixed(2)}vh + 22px)`,
          left: `calc(50% - ${t.cardHeight * 50 * CARD_W}vh)`,
          width: `${t.cardHeight * 100 * CARD_W}vh`,
          color: INK,
          fontFamily: DISPLAY,
        }}
      >
        {/* No caption on the page; screen readers still hear each plate. */}
        <p key={plate} aria-live="polite" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>
          Plate {PLATES[plate].numeral}. {PLATES[plate].caption}
        </p>
        <div style={{ display: "flex", gap: 14 }}>
          {PLATES.map((p, i) => (
            <button
              key={p.numeral}
              onClick={() => pick(i)}
              aria-label={`Plate ${p.numeral}: ${p.caption}`}
              style={{ all: "unset", cursor: "pointer", fontFamily: MONO, fontSize: 9, letterSpacing: "0.16em", color: i === plate ? "rgba(43,38,32,0.85)" : "rgba(43,38,32,0.3)" }}
            >
              {p.numeral}
            </button>
          ))}
        </div>
        <style>{`@keyframes bp-caption { 0% { opacity: 0 } 35% { opacity: 0 } 100% { opacity: 1 } }`}</style>
      </div>

      <div style={{ ...LABEL, position: "absolute", left: 32, bottom: 28 }}>
        <p style={{ ...LABEL_P, fontSize: 10, opacity: 0.85 }}>Glint: Black Print</p>
        <p style={{ ...LABEL_P, opacity: 0.45 }}>A book plate, found in the sheen</p>
      </div>
      <div style={{ ...LABEL, position: "absolute", right: 32, bottom: 28, textAlign: "right" }}>
        <p style={{ ...LABEL_P, opacity: 0.45 }}>Move to find the light, click for the next plate</p>
      </div>
    </div>
  );
}

export default function GlintBlackPrint() {
  return (
    <DesktopOnlyLab title="Glint: Black Print">
      <BlackPrintContent />
    </DesktopOnlyLab>
  );
}
