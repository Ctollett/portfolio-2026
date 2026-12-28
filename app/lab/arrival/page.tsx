"use client";

import { useEffect, useMemo, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { DesktopOnlyLab } from "@/components/DesktopOnlyLab";
import { useTuning } from "@/components/TuningPanel";

// Arrival (Optics / Focus, Near and soft). An editorial collage whose
// photographs arrive from in front of the screen. Each starts close to the
// lens, huge, warm and out of focus, then travels into the page and comes
// sharp as it reaches the focal plane, one after another. Scroll and the
// spread sinks deeper into the page while the next arrives from in front:
// the movement is always inward.
//
// One thin-lens model drives everything. An image at depth d (the page is at
// F) is drawn at scale F/d around the centre of the frame, with a circle of
// confusion of aperture * |d - F| / d. So nearness, size and softness move
// together, and images away from the centre come in from outside the frame.

type Photo = { src: string; x: number; y: number; w: number; h: number; label: string };
type Spread = { line: string; photos: Photo[] };

// Layout in units of the frame's short side (u), centred, y down. Each
// spread mixes squares, upright 2:3 and wide 3:2 prints across a wide range
// of sizes (the plates are centre-cropped to each card's shape).
const SPREADS: Spread[] = [
  {
    line: "Everything arrives out of focus first.",
    photos: [
      // Green.
      { src: "/arrival/green-lacewing.jpg", x: -0.17, y: -0.08, w: 0.18, h: 0.27, label: "Lacewing" },
      { src: "/arrival/green-celadon-bowl.jpg", x: 0.0, y: -0.19, w: 0.11, h: 0.11, label: "Celadon bowl" },
      { src: "/arrival/green-rice-terraces.jpg", x: 0.13, y: -0.1, w: 0.24, h: 0.16, label: "Rice terraces" },
      { src: "/arrival/green-fork-seaweed.jpg", x: 0.0, y: 0.06, w: 0.13, h: 0.195, label: "Fork, seaweed" },
      { src: "/arrival/green-peridot.jpg", x: 0.16, y: 0.1, w: 0.15, h: 0.15, label: "Peridot" },
      { src: "/arrival/green-bowl-stack.jpg", x: -0.15, y: 0.16, w: 0.09, h: 0.135, label: "Stacked bowls" },
    ],
  },
  {
    line: "Hold still, and it settles.",
    photos: [
      // Amber.
      { src: "/arrival/amber-pear-jar.jpg", x: -0.02, y: -0.12, w: 0.17, h: 0.255, label: "Pears in jar" },
      { src: "/arrival/amber-agate.jpg", x: -0.19, y: -0.17, w: 0.1, h: 0.1, label: "Agate, cut" },
      { src: "/arrival/amber-wheat-field.jpg", x: -0.14, y: 0.1, w: 0.25, h: 0.167, label: "Wheat field" },
      { src: "/arrival/amber-geiger-counter.jpg", x: 0.15, y: -0.15, w: 0.1, h: 0.15, label: "Geiger counter" },
      { src: "/arrival/amber-glove-pear.jpg", x: 0.17, y: 0.04, w: 0.16, h: 0.16, label: "Glove, pear" },
      { src: "/arrival/amber-film-negatives.jpg", x: 0.04, y: 0.15, w: 0.11, h: 0.165, label: "Negatives" },
    ],
  },
  {
    line: "Some things are kept only to be looked at.",
    photos: [
      // Slate blue.
      { src: "/arrival/slate-whale-skeleton.jpg", x: 0.12, y: -0.13, w: 0.26, h: 0.173, label: "Whale skeleton" },
      { src: "/arrival/slate-heron.jpg", x: -0.14, y: -0.13, w: 0.13, h: 0.195, label: "Grey heron" },
      { src: "/arrival/slate-quarry.jpg", x: -0.17, y: 0.08, w: 0.18, h: 0.18, label: "Slate quarry" },
      { src: "/arrival/slate-octopus-jar.jpg", x: 0.0, y: 0.03, w: 0.14, h: 0.21, label: "Octopus, preserved" },
      { src: "/arrival/slate-tape-recorder.jpg", x: 0.17, y: 0.06, w: 0.11, h: 0.11, label: "Tape recorder" },
      { src: "/arrival/slate-hydrangea.jpg", x: 0.08, y: 0.18, w: 0.09, h: 0.135, label: "Hydrangea" },
    ],
  },
  {
    line: "Nothing here has moved in years.",
    photos: [
      // Oxblood.
      { src: "/arrival/oxblood-factory.jpg", x: -0.12, y: -0.15, w: 0.24, h: 0.16, label: "Factory" },
      { src: "/arrival/oxblood-pomegranate.jpg", x: 0.07, y: -0.2, w: 0.1, h: 0.1, label: "Pomegranate" },
      { src: "/arrival/oxblood-stag.jpg", x: 0.17, y: -0.02, w: 0.17, h: 0.255, label: "Stag" },
      { src: "/arrival/oxblood-wax-seal.jpg", x: -0.01, y: 0.03, w: 0.14, h: 0.14, label: "Wax seal" },
      { src: "/arrival/oxblood-lighthouse.jpg", x: -0.18, y: 0.08, w: 0.12, h: 0.18, label: "Lighthouse" },
      { src: "/arrival/oxblood-rosehips.jpg", x: 0.06, y: 0.17, w: 0.09, h: 0.135, label: "Rose hips" },
    ],
  },
  {
    line: "It was here before anyone looked.",
    photos: [
      // Violet.
      { src: "/arrival/violet-greenhouse.jpg", x: 0.0, y: -0.15, w: 0.25, h: 0.167, label: "Greenhouse" },
      { src: "/arrival/violet-valve.jpg", x: -0.21, y: -0.15, w: 0.08, h: 0.12, label: "Valve" },
      { src: "/arrival/violet-lavender.jpg", x: 0.19, y: -0.05, w: 0.13, h: 0.195, label: "Lavender" },
      { src: "/arrival/violet-mountains.jpg", x: -0.14, y: 0.07, w: 0.17, h: 0.17, label: "Mountain range" },
      { src: "/arrival/violet-bottle.jpg", x: 0.04, y: 0.06, w: 0.11, h: 0.165, label: "Glass bottle" },
      { src: "/arrival/violet-feathers.jpg", x: 0.17, y: 0.14, w: 0.11, h: 0.11, label: "Feathers" },
    ],
  },
];
// Matte off-black for all type: the colour lives in the plates, not the ink.
const INK = "#262523";

// The lowest print edge of a spread, in layout units from the frame's centre.
// The caption hangs a fixed CAPTION_GAP below it.
function captionAt(i: number) {
  return Math.max(...SPREADS[i].photos.map((p) => p.y + p.h / 2));
}
// px, on the 4pt scale (14 x 4).
const CAPTION_GAP = 56;
// One layout unit on screen (the frame's short side), as CSS.
const UNIT = "min(100vh, 100vw / 1.5)";
// Where a print's figure number sits: just outside one of its corners, the
// first that doesn't land on another print (below left, then below right,
// above left, above right). Returns the anchor in layout units and which
// side of it the number hangs from.
function figAt(spread: number, j: number) {
  const ps = SPREADS[spread].photos;
  const p = ps[j];
  const l = p.x - p.w / 2, r = p.x + p.w / 2, t = p.y - p.h / 2, b = p.y + p.h / 2;
  const BW = 0.03, BH = 0.02; // the number's box, roughly, in layout units
  const spots = [
    { x: l, y: b, right: false, above: false },
    { x: r, y: b, right: true, above: false },
    { x: l, y: t, right: false, above: true },
    { x: r, y: t, right: true, above: true },
  ];
  const clear = (s: (typeof spots)[number]) => {
    const x0 = s.right ? s.x - BW : s.x, y0 = s.above ? s.y - BH : s.y;
    return ps.every((q, k) => k === j || x0 + BW < q.x - q.w / 2 || x0 > q.x + q.w / 2 || y0 + BH < q.y - q.h / 2 || y0 > q.y + q.h / 2);
  };
  return spots.find(clear) ?? spots[0];
}
// Figures are numbered straight through the plates, as in a reference book.
function figNo(spread: number, j: number) {
  let n = j + 1;
  for (let i = 0; i < spread; i++) n += SPREADS[i].photos.length;
  return String(n);
}

const PAD = 0.35; // transparent margin around each print, of its height
const RADIUS = 0.013; // corner radius, in layout units
const PHOTO_GRAIN = 0.09; // grain baked into each photograph, 0..1
const DISPLAY = "'PP Editorial New', Georgia, serif";
const MONO = "'PP Supply Mono', monospace";

type Tuning = {
  aperture: number;
  maxBlur: number;
  near: number;
  recede: number;
  stagger: number;
  stiffness: number;
  damping: number;
  follow: number;
  followDamping: number;
  travel: number;
  commit: number;
  snapDelay: number;
  warm: number;
  size: number;
  fringe: number;
  bloom: number;
  halo: number;
  filmGrain: number;
  screenGrain: number;
  blurGrain: number;
  saturate: number;
  glassGrain: number;
  glass: number;
  lift: number;
  bulge: number;
  refract: number;
  split: number;
};

// ---------------------------------------------------------------- shader

const VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vWorld;
  void main() {
    vUv = uv;
    vWorld = (modelMatrix * vec4(position, 1.0)).xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Premultiplied, padded print: color and coverage blur together, so a
// defocused print's edge falls off in its own colors (see PATTERNS.md).
const FRAG = /* glsl */ `
  uniform sampler2D uTex;
  uniform vec2 uTexSize;
  uniform vec2 uBlurUv;
  uniform float uBlurTex;
  uniform float uNear;
  uniform float uWarm;
  uniform float uAlpha;
  uniform float uFringe;
  uniform vec2 uSplit;
  uniform float uBloom;
  uniform float uHalo;
  uniform float uGlassGrain;
  uniform float uSoft;
  uniform float uBlurGrain;
  uniform float uSaturate;
  uniform vec2 uSeed;
  uniform vec2 uRestPx;
  uniform vec2 uQuadPx;
  uniform vec2 uHalfPx;
  uniform float uRadiusPx;
  uniform float uGlass;
  uniform float uLift;
  uniform float uBulge;
  uniform float uRefract;
  uniform vec3 uBg;
  uniform float uT;
  uniform float uBlurPx;
  uniform vec3 uLight;
  uniform float uEye;
  uniform vec2 uShadowDir;
  varying vec2 vWorld;
  varying vec2 vUv;

  // One tap, in linear light, with its highlights pushed brighter than the
  // print can show (the photograph clipped them; a lens would not have).
  // Blurring that spreads bright areas wider and further than the rest, the
  // way lights bloom out of focus. hl is how much of the tap is highlight.
  vec4 tap(vec2 uv, float lod, out float hl) {
    vec4 s = textureLod(uTex, uv, lod);
    vec3 c = pow(s.rgb / max(s.a, 1e-4), vec3(2.2));
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    hl = smoothstep(0.3, 1.0, l);
    hl *= hl;
    c *= 1.0 + uBloom * hl;
    return vec4(c * s.a, s.a);
  }

  float hash(vec2 p) {
    p = fract(p * vec2(443.897, 441.423));
    p += dot(p, p.yx + 19.19);
    return fract((p.x + p.y) * p.x);
  }

  // Integer hash (PCG) for grain: the float hash left a woven pattern at
  // one sample per pixel.
  uint pcg(uint v) {
    uint st = v * 747796405u + 2891336453u;
    uint w = ((st >> ((st >> 28u) + 4u)) ^ st) * 277803737u;
    return (w >> 22u) ^ w;
  }
  float grain(vec2 px, vec2 seed, uint k) {
    uvec2 q = uvec2(ivec2(px + seed));
    return float(pcg(q.x + pcg(q.y + pcg(k)))) / 4294967295.0;
  }

  float vnoise(vec2 x) {
    vec2 i = floor(x);
    vec2 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  // Soft shoulder: values past the print's white roll off instead of clipping.
  vec3 shoulder(vec3 c) {
    vec3 k = max(c - 0.75, 0.0);
    return min(c, 0.75) + 0.25 * (1.0 - exp(-k / 0.25));
  }

  float roundBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    // Card space: px from the card's centre (y up), -1..1 across it (cc),
    // and the card's own 0..1 uv (cardUv).
    vec2 p = (vUv - 0.5) * uQuadPx;
    float sd = roundBox(p, uHalfPx, uRadiusPx);
    vec2 cc = p / uHalfPx;
    vec2 cardUv = cc * 0.5 + 0.5;

    // The glass edge, as in Arc Gallery's glass orbs, carried over from a
    // circle to a rounded card. edgeFactor is 1 at the rim and 0 at
    // EDGE_W (of the card's short side) in, measured from a rounder outline
    // with an analytic normal so the corners turn smoothly (no mitre).
    float minHalf = min(uHalfPx.x, uHalfPx.y);
    float EW = 0.16 * 2.0 * minHalf;
    float R = max(uRadiusPx, EW);
    vec2 q = abs(p) - uHalfPx + R;
    vec2 qp = max(q, 0.0);
    float ql = length(qp);
    float sdR = ql + min(max(q.x, q.y), 0.0) - R;
    vec2 grad = sign(p) * (ql > 0.0 ? qp / ql : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0)));
    // Widened by the blur, so the edge is as soft as the print in flight.
    float edgeFactor = 1.0 - smoothstep(0.0, EW + uBlurPx * 0.5, max(0.0, -sdR));
    float ef2 = edgeFactor * edgeFactor;
    // Light direction on the page: toward the shared top-left light.
    vec2 lightDir = normalize(uLight.xy - vWorld + 1e-5);
    float litFactor = max(0.0, dot(grad, lightDir));

    // Arc Gallery's refraction: barrel magnification, a slow wave warp
    // that strengthens toward the rim (driven by scroll), and chromatic
    // aberration along the light that grows at the rim, most on the lit
    // side. Unlike the orbs, the picture is not inverted. uBulge scales
    // the barrel, uRefract the warp and aberration (1 = Arc's values).
    // Computed once as a per-channel shift, used by the sharp and the
    // blurred path alike, so the glass is the same in flight and at rest
    // (switching it on only when sharp flickered as a print settled).
    // Fades to nothing just outside the card so the silhouette is kept.
    float PI = 3.14159265;
    vec2 cu = cardUv - 0.5;
    float r2 = dot(cu, cu);
    float barrel = 1.0 / (1.0 + 2.2 * uBulge * r2);
    float wx = sin(cardUv.y * PI * 2.0 + uT * 1.1) * 0.028;
    float wy = sin(cardUv.x * PI * 2.0 + uT * 0.9) * 0.028;
    vec2 warp = vec2(wx, wy) * (0.15 + ef2 * 0.85) * uRefract;
    vec2 pUv = clamp(0.5 + cu * barrel + warp, 0.001, 0.999);
    float caStr = (0.004 + ef2 * 0.011 + ef2 * litFactor * 0.008) * uRefract;
    vec2 kq = 2.0 * uHalfPx / uQuadPx;
    float inCard = 1.0 - smoothstep(-1.0, uBlurPx + 1.0, sd);
    vec2 shR = (0.5 + (clamp(pUv + lightDir * caStr, 0.001, 0.999) - 0.5) * kq - vUv) * inCard;
    vec2 shG = (0.5 + (pUv - 0.5) * kq - vUv) * inCard;
    vec2 shB = (0.5 + (clamp(pUv - lightDir * caStr, 0.001, 0.999) - 0.5) * kq - vUv) * inCard;

    vec3 col;
    float cov;
    if (uBlurTex < 0.5) {
      vec4 sr = texture2D(uTex, vUv + shR);
      vec4 sg = texture2D(uTex, vUv + shG);
      vec4 sb = texture2D(uTex, vUv + shB);
      cov = texture2D(uTex, vUv).a;
      col = vec3(sr.r / max(sr.a, 1e-4), sg.g / max(sg.a, 1e-4), sb.b / max(sb.a, 1e-4));
    } else {
      // Smooth falloff (Gaussian-weighted disc) rather than a hard-edged
      // disc. Each channel focuses at a slightly different depth (uFringe,
      // signed by which side of focus) and sits a little off register
      // (uSplit): an approximation of chromatic aberration, not traced.
      // Each tap reads a coarser mip than the tap spacing needs, so a
      // boosted highlight smears between taps instead of showing as dots.
      float lod = log2(max(uBlurTex / 1.4, 1.0));
      float kr = 1.0 + uFringe;
      float kb = 1.0 - uFringe;
      vec2 cr = vec2(0.0);
      vec2 cg = vec2(0.0);
      vec2 cb = vec2(0.0);
      float halo = 0.0;
      float ws = 0.0;
      for (int i = 0; i < 20; i++) {
        float fi = float(i);
        float r = sqrt((fi + 0.5) / 20.0);
        float a = fi * 2.39996;
        float w = exp(-2.2 * r * r);
        vec2 o = vec2(cos(a), sin(a)) * r * uBlurUv;
        float h;
        vec4 R = tap(vUv + shR + o * kr + uSplit, lod, h);
        cr += vec2(R.r, R.a) * w;
        halo += h * R.a * w;
        vec4 G = tap(vUv + shG + o, lod, h);
        cg += vec2(G.g, G.a) * w;
        vec4 B = tap(vUv + shB + o * kb - uSplit, lod, h);
        cb += vec2(B.b, B.a) * w;
        ws += w;
      }
      cr /= ws;
      cg /= ws;
      cb /= ws;
      halo /= ws;
      cov = max(cg.y, max(cr.y, cb.y));
      vec3 lin = vec3(cr.x, cg.x, cb.x) / max(cov, 1e-4);
      // Halation: highlights bleed a red-orange glow into what surrounds
      // them, as light scattering back through film's red layer does.
      lin += vec3(1.0, 0.38, 0.1) * (halo / max(cov, 1e-4)) * uHalo;
      // Smeared colour stays rich, as in the references: out of focus the
      // colours run together but keep their depth instead of going milky.
      float ll = dot(lin, vec3(0.2126, 0.7152, 0.0722));
      lin = max(mix(vec3(ll), lin, 1.0 + uSaturate * uSoft), 0.0);
      col = pow(shoulder(lin), vec3(1.0 / 2.2));
    }
    // Close to the lens a print runs warm, like skin or a hand near the
    // camera in the Near and soft references.
    vec3 warm = col * vec3(1.14, 0.93, 0.78) + vec3(0.04, 0.012, 0.0);
    col = mix(col, warm, uWarm * uNear);

    // A small screen under glass. Card space in px, y up, light from the
    // upper left. Analytic, so it only shows as the print comes into focus
    // (uGlass and uLift carry the focus); in flight the print is just soft.
    if (uGlass > 0.0) {
      // The glass shading softens away as the print defocuses: a print
      // in flight is just smeared colour (refraction still bends it, so the
      // fade is smooth and nothing switches on or off).
      float g = min(uGlass, 1.5) * (1.0 - smoothstep(0.0, 0.6, uSoft));
      // Arc Gallery's edge shading: the page colour seeping in at the rim,
      // a cool glass tint and darkening toward it, a broad rim light on the
      // side facing the light, a bright line right at the edge, and a
      // slight lift in the middle.
      col = mix(col, uBg, ef2 * 0.10 * g);
      col = mix(col, col * vec3(0.93, 0.97, 1.0), edgeFactor * 0.30 * g);
      col *= 1.0 - edgeFactor * 0.22 * g;
      col += pow(edgeFactor * litFactor, 2.0) * 0.28 * g;
      col += smoothstep(0.86, 1.0, edgeFactor) * 0.18 * g;
      col += (1.0 - edgeFactor) * 0.04 * g;
      // Reflection of the shared light on the curved face: each card turns
      // its top-left toward it and catches a hotspot there.
      vec3 P = vec3(vWorld, 0.0);
      vec3 toL = normalize(uLight - P);
      vec3 toE = normalize(vec3(0.0, 0.0, uEye) - P);
      vec3 H = normalize(toL + toE);
      vec3 N = normalize(vec3(cc * 0.56 * uBulge, 1.0));
      float nh = max(dot(N, H), 0.0);
      float sheen = 0.16 * pow(nh, 8.0) + 0.1 * pow(nh, 40.0) + 0.3 * pow(nh, 220.0);
      col = 1.0 - (1.0 - col) * (1.0 - sheen * g);
      // The glass's own surface: a fine, fixed texture, held in card space
      // so it travels and scales with the card, faint in the middle and
      // strongest at the rim and where the light catches it (Arc Gallery
      // does the same). uGlassGrain fades with focus, as a defocused
      // surface would lose it.
      float gt = vnoise(cardUv * uRestPx / 1.1) - 0.5;
      col += gt * (0.02 + edgeFactor * 0.05) * (0.6 + litFactor) * uGlassGrain;
    }
    // Film grain on the defocused print only, re-seeded at 24fps, in
    // device pixels: mostly luminance with a little colour, heaviest in the
    // midtones. It also breaks up the soft edge, so the print dissolves into
    // the page in grain rather than a clean gradient (blur.png, blur-2.png).
    if (uBlurGrain > 0.0 && uSoft > 0.0) {
      vec2 gp = floor(gl_FragCoord.xy);
      float n = grain(gp, uSeed, 1u) + grain(gp, uSeed, 2u) - 1.0;
      vec3 nc = vec3(grain(gp, uSeed, 3u), grain(gp, uSeed, 4u), grain(gp, uSeed, 5u)) - 0.5;
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      float mid = 0.35 + 0.65 * (1.0 - abs(lum - 0.5) * 2.0);
      float amt = uBlurGrain * uSoft;
      col = clamp(col + (n * 0.9 + nc * 0.35) * amt * mid, 0.0, 1.0);
      cov = clamp(cov + n * amt * 1.6 * cov * (1.0 - cov) * 4.0, 0.0, 1.0);
    }
    float alpha = cov * uAlpha;
    vec4 card = vec4(col * alpha, alpha);
    // Lifted off the page: a tight contact shadow and a soft one, offset
    // down and right, drawn in the print's own margin so it stacks with it.
    float sa = 0.0;
    if (uLift > 0.0) {
      float s1 = roundBox(p - uShadowDir * 2.0, uHalfPx, uRadiusPx);
      float s2 = roundBox(p - uShadowDir * 10.0, uHalfPx, uRadiusPx);
      sa = (0.35 * exp(-max(s1, 0.0) / 2.5) + 0.3 * exp(-max(s2, 0.0) / 14.0)) * uLift * uAlpha;
      sa = min(sa, 0.8);
    }
    vec4 shade = vec4(vec3(0.2, 0.14, 0.09) * sa, sa);
    vec4 outc = card + shade * (1.0 - card.a);
    if (outc.a < 0.002) discard;
    gl_FragColor = outc;
  }
`;

// Camera grain: signed noise over the whole frame, drawn last. Lightens or
// darkens by a warm near-black or white at low alpha, so it reads on the
// page and the prints alike.
const FILM_FRAG = /* glsl */ `
  uniform float uAmt;
  uniform float uPx;
  uniform vec2 uSeed;
  // Integer hash (PCG) for grain: the float hash left a woven pattern at
  // one sample per pixel.
  uint pcg(uint v) {
    uint st = v * 747796405u + 2891336453u;
    uint w = ((st >> ((st >> 28u) + 4u)) ^ st) * 277803737u;
    return (w >> 22u) ^ w;
  }
  float grain(vec2 px, vec2 seed, uint k) {
    uvec2 q = uvec2(ivec2(px + seed));
    return float(pcg(q.x + pcg(q.y + pcg(k)))) / 4294967295.0;
  }
  void main() {
    vec2 g = floor(gl_FragCoord.xy / uPx);
    float n = grain(g, uSeed, 1u) + grain(g, uSeed, 2u) - 1.0;
    float a = min(abs(n) * uAmt, 1.0);
    vec3 c = n > 0.0 ? vec3(1.0, 0.99, 0.96) : vec3(0.12, 0.09, 0.07);
    gl_FragColor = vec4(c * a, a);
  }
`;

// ---------------------------------------------------------------- world

type Item = {
  spread: number;
  order: number;
  photo: Photo;
  z: number; // log depth: 0 on the page, < 0 nearer, > 0 deeper
};
type World = {
  items: Item[];
  // Scroll position in spreads: 0 is the first spread on the page, 1 the
  // second, -1 the first still waiting in front of the lens. The wheel
  // moves target; pos follows it on a spring.
  pos: number;
  vel: number;
  target: number;
  dir: number;
  lastWheel: number;
  snapped: boolean;
  shown: number;
  time: number;
  vw: number;
  vh: number;
  started: boolean;
  onSpread: ((i: number) => void) | null;
  line: HTMLElement | null;
  grain: HTMLElement | null;
  grainFrame: number;
};

function createWorld(): World {
  const items: Item[] = [];
  SPREADS.forEach((s, si) => s.photos.forEach((photo, order) => items.push({ spread: si, order, photo, z: -3 })));
  return {
    items,
    pos: -1,
    vel: 0,
    target: 0,
    dir: 1,
    lastWheel: -10,
    snapped: true,
    shown: 0,
    time: 0,
    vw: 1,
    vh: 1,
    started: false,
    onSpread: null,
    line: null,
    grain: null,
    grainFrame: -1,
  };
}

const LAST = SPREADS.length - 1;

// Depth of a print for a given scroll position. Its spread's place r runs
// -1 (waiting in front) to 0 (on the page) to 1 (sunk behind). Each print
// takes its own window of that run, offset by its order, so scrolling
// brings them in one after another; scrolling back reverses it exactly.
// A settled spread holds still for this much of the scroll either side, so a
// spring overshoot, a stray wheel tick or the overscroll at either end never
// starts the back print sinking (order 0 sinks first, with no stagger).
const HOLD = 0.1;

function depthAt(it: Item, pos: number, t: Tuning) {
  const n = SPREADS[it.spread].photos.length;
  const r0 = pos - it.spread;
  const r = Math.sign(r0) * Math.max(Math.abs(r0) - HOLD, 0) / (1 - HOLD);
  const g = t.stagger;
  if (r <= 0) {
    const pa = clamp01((r + 1 - it.order * g) / (1 - (n - 1) * g));
    // Quicker from the lens, slowing into focus; gentler than the timed
    // version so a print doesn't sharpen long before the scroll gets there.
    return t.near * (1 - pa) * (1 - pa);
  }
  const hg = g * 0.5;
  const ps = clamp01((r - it.order * hg) / (1 - (n - 1) * hg));
  return Math.log(t.recede) * (ps * ps * (3 - 2 * ps) + Math.max(r - 1, 0));
}

function clamp01(x: number) {
  return Math.min(Math.max(x, 0), 1);
}

// Keys and the opening: go to a spread and let the settle spring take it.
function goTo(w: World, next: number) {
  w.target = Math.max(0, Math.min(LAST, next));
  w.snapped = true;
  w.started = true;
}

function wheel(w: World, e: WheelEvent, t: Tuning) {
  e.preventDefault();
  let d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  if (e.deltaMode === 1) d *= 16;
  else if (e.deltaMode === 2) d *= w.vh;
  if (d === 0) return;
  // A little give at either end, all inside HOLD so nothing moves there.
  w.target = Math.max(-0.06, Math.min(LAST + 0.06, w.target + d / t.travel));
  w.dir = Math.sign(d);
  w.lastWheel = w.time;
  w.snapped = false;
}

function smoothstep(x: number, a: number, b: number) {
  const k = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return k * k * (3 - 2 * k);
}

type Mesh = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

function step(w: World, meshes: Mesh[], film: Mesh, t: Tuning, reduced: boolean, dtIn: number, dpr: number) {
  const dt = Math.min(dtIn, 1 / 20);
  w.time += dt;
  w.started = true;

  // Once the wheel goes quiet, commit: past t.commit of the way in the
  // direction of travel goes on to the next spread, otherwise back.
  if (!w.snapped && w.time - w.lastWheel > t.snapDelay) {
    const k = w.dir > 0 ? Math.floor(w.target + 1 - t.commit) : Math.ceil(w.target - 1 + t.commit);
    w.target = Math.max(0, Math.min(LAST, k));
    w.snapped = true;
  }
  if (reduced) {
    w.target = Math.max(0, Math.min(LAST, Math.round(w.target)));
    w.pos = w.target;
    w.vel = 0;
  } else {
    // Tight while the wheel is driving, so the prints stay with the hand;
    // heavier once released, so they settle with a little overshoot.
    const k = w.snapped ? t.stiffness : t.follow;
    const c = w.snapped ? t.damping : t.followDamping;
    const sub = 4;
    const h = dt / sub;
    for (let s = 0; s < sub; s++) {
      w.vel += (k * (w.target - w.pos) - c * w.vel) * h;
      w.pos += w.vel * h;
    }
  }
  const shown = Math.max(0, Math.min(LAST, Math.round(w.pos)));
  if (shown !== w.shown) {
    w.shown = shown;
    w.onSpread?.(shown);
  }
  // Camera grain over the whole frame, page included, as if the scene
  // were shot on film: re-seeded each frame at 24fps, faint at rest and
  // heavier while a spread is in flight (the blur references).
  const fu = film.material.uniforms;
  film.scale.set(w.vw, w.vh, 1);
  // Constant: the page itself never goes soft, so its grain never grows.
  fu.uAmt.value = t.filmGrain;
  // Whole device pixels: fractional cells beat against the pixel grid
  // and showed as a woven pattern.
  fu.uPx.value = Math.max(1, Math.round(dpr));
  const frame = reduced ? 0 : Math.floor(w.time * 24);
  fu.uSeed.value.set((frame * 17.31) % 997, (frame * 31.77) % 991);
  // The screen grain overlay jumps to a new offset in its noise tile each
  // film frame, so the grain moves at 24fps rather than sliding.
  if (w.grain && frame !== w.grainFrame) {
    w.grainFrame = frame;
    w.grain.style.backgroundPosition = `${(frame * 73) % 256}px ${(frame * 151) % 256}px`;
  }

  // The line under the collage is in focus only while its spread is.
  if (w.line) {
    const f = 1 - smoothstep(Math.abs(w.pos - shown), 0.04, 0.3);
    w.line.style.opacity = String(f);
    w.line.style.filter = `blur(${((1 - f) * 8).toFixed(2)}px)`;
    w.line.style.transform = `scale(${(1 + (1 - f) * 0.03).toFixed(4)})`;
  }

  // The page sits at F; one unit of layout is the frame's short side.
  const F = 1000;
  const u = Math.min(w.vh, w.vw / 1.5) * t.size;

  w.items.forEach((it, i) => {
    it.z = depthAt(it, w.pos, t);
    const d = F * Math.exp(it.z);
    const mesh = meshes[i];
    // Hidden in front of the lens, and gone once sunk well behind.
    const alpha = smoothstep(it.z, t.near * 0.92, t.near * 0.55) * (1 - smoothstep(it.z, Math.log(t.recede) * 0.3, Math.log(t.recede) * 0.9));
    if (alpha < 0.003) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;

    const scale = F / d;
    const p = it.photo;
    const cw = p.w * u * scale;
    const ch = p.h * u * scale;
    const pad = PAD * p.h * u * scale;
    const qw = cw + pad * 2;
    const qh = ch + pad * 2;
    mesh.position.set(p.x * u * scale, -p.y * u * scale, 0);
    mesh.scale.set(qw, qh, 1);
    // A fixed stack: later spreads over earlier ones, later prints over
    // earlier ones. Sorting by live depth let neighbours swap places on
    // every spring overshoot, which flickered where prints overlap.
    mesh.renderOrder = it.spread * 100 + it.order;

    // Circle of confusion on screen, capped and kept inside the margin.
    const blurPx = Math.min((t.aperture * Math.abs(d - F)) / d, t.maxBlur, pad * 0.9);
    const un = mesh.material.uniforms;
    un.uBlurUv.value.set(blurPx / qw, blurPx / qh);
    un.uBlurTex.value = blurPx * (un.uTexSize.value.y / qh);
    un.uNear.value = smoothstep(-it.z, 0, -t.near);
    un.uWarm.value = t.warm;
    un.uAlpha.value = alpha;

    // Fringe: red focuses beyond blue in front of the page, the other way
    // behind it, both growing with the blur. Off register along the line
    // from the centre of the frame, like a lens's lateral colour.
    const defocus = Math.min(blurPx / t.maxBlur, 1);
    const soft = Math.min(defocus * 3, 1);
    un.uFringe.value = t.fringe * Math.sign(-it.z) * soft;
    un.uBloom.value = t.bloom * soft;
    un.uHalo.value = t.halo * soft;
    un.uGlassGrain.value = t.glassGrain * (1 - soft);
    un.uSoft.value = soft;
    un.uBlurGrain.value = reduced ? 0 : t.blurGrain;
    un.uSaturate.value = t.saturate;
    un.uSeed.value.copy(fu.uSeed.value);
    un.uRestPx.value.set(p.w * u, p.h * u);
    un.uQuadPx.value.set(qw, qh);
    un.uHalfPx.value.set(cw / 2, ch / 2);
    un.uRadiusPx.value = RADIUS * u * scale;
    // Glass and lift arrive as the print settles; a sinking print loses
    // its lift at once.
    const focus = 1 - soft;
    // The light: just past the top-left corner, a little above the page.
    const lx = -w.vw * 0.55;
    const ly = w.vh * 0.6;
    const lz = Math.max(w.vw, w.vh) * 0.45;
    un.uLight.value.set(lx, ly, lz);
    un.uEye.value = Math.max(w.vw, w.vh) * 1.2;
    // Shadows fall away from the light, from each card's centre.
    const sx = p.x * u * scale - lx;
    const sy = -p.y * u * scale - ly;
    const sl = Math.hypot(sx, sy) || 1;
    un.uShadowDir.value.set(sx / sl, sy / sl);
    // The glass is always on: a print arrives as glass and stays glass.
    un.uGlass.value = t.glass;
    un.uBulge.value = t.bulge;
    un.uRefract.value = t.refract;
    un.uBlurPx.value = blurPx;
    // Arc Gallery drives its warp from scroll px; same rate here.
    un.uT.value = w.pos * t.travel * 0.0055;
    un.uLift.value = t.lift * focus * (1 - smoothstep(it.z, 0.02, 0.2));
    const cx = p.x * u * scale;
    const cy = -p.y * u * scale;
    const cl = Math.hypot(cx, cy) || 1;
    const sp = t.split * defocus;
    un.uSplit.value.set(((cx / cl) * sp) / qw, ((cy / cl) * sp) / qh);
  });
}

// ---------------------------------------------------------------- scene

function Scene({ world, textures, t, reduced }: { world: World; textures: THREE.Texture[]; t: Tuning; reduced: boolean }) {
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const { group, meshes, film } = useMemo(() => {
    const g = new THREE.Group();
    const geo = new THREE.PlaneGeometry(1, 1);
    const ms = textures.map((tex) => {
      const cv = tex.image as HTMLCanvasElement;
      const mat = new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        premultipliedAlpha: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          uTex: { value: tex },
          uTexSize: { value: new THREE.Vector2(cv.width, cv.height) },
          uBlurUv: { value: new THREE.Vector2() },
          uBlurTex: { value: 0 },
          uNear: { value: 0 },
          uWarm: { value: 0 },
          uAlpha: { value: 0 },
          uFringe: { value: 0 },
          uSplit: { value: new THREE.Vector2() },
          uBloom: { value: 0 },
          uHalo: { value: 0 },
          uGlassGrain: { value: 0 },
          uSoft: { value: 0 },
          uBlurGrain: { value: 0 },
          uSaturate: { value: 0 },
          uSeed: { value: new THREE.Vector2() },
          uRestPx: { value: new THREE.Vector2(1, 1) },
          uQuadPx: { value: new THREE.Vector2(1, 1) },
          uHalfPx: { value: new THREE.Vector2(1, 1) },
          uRadiusPx: { value: 0 },
          uGlass: { value: 0 },
          uLift: { value: 0 },
          uBulge: { value: 0 },
          uRefract: { value: 0 },
          // The page colour, for the rim to pick up.
          uBg: { value: new THREE.Vector3(0xef / 255, 0xea / 255, 0xe0 / 255) },
          uT: { value: 0 },
          uBlurPx: { value: 0 },
          uLight: { value: new THREE.Vector3() },
          uEye: { value: 1 },
          uShadowDir: { value: new THREE.Vector2(0.4, -0.9) },
        },
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      g.add(mesh);
      return mesh;
    });
    const film = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FILM_FRAG,
        transparent: true,
        premultipliedAlpha: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        depthTest: false,
        depthWrite: false,
        uniforms: { uAmt: { value: 0 }, uPx: { value: 1 }, uSeed: { value: new THREE.Vector2() } },
      })
    );
    film.renderOrder = 1e7;
    g.add(film);
    return { group: g, meshes: ms, film };
  }, [textures]);

  useEffect(() => {
    return () => {
      meshes.forEach((m) => m.material.dispose());
      film.material.dispose();
      meshes[0]?.geometry.dispose();
    };
  }, [meshes, film]);

  useFrame((_, dt) => {
    setViewport(world, size.width, size.height);
    step(world, meshes, film, t, reduced, dt, dpr);
  });
  return <primitive object={group} />;
}

function setViewport(w: World, vw: number, vh: number) {
  w.vw = vw;
  w.vh = vh;
}

// Each print is cropped to its layout's proportions and drawn into a canvas
// with a transparent margin, premultiplied, with mipmaps for the blur.
function loadTextures(items: Item[]): Promise<THREE.Texture[]> {
  return Promise.all(
    items.map(async ({ photo }) => {
      const img = new Image();
      img.src = photo.src;
      await img.decode();
      const aspect = photo.w / photo.h;
      const H = 900;
      const W = Math.round(H * aspect);
      const m = Math.round(H * PAD);
      const ia = img.width / img.height;
      const sw = ia > aspect ? img.height * aspect : img.width;
      const sh = ia > aspect ? img.height : img.width / aspect;
      const cv = document.createElement("canvas");
      cv.width = W + m * 2;
      cv.height = H + m * 2;
      const ctx = cv.getContext("2d")!;
      // Rounded in the texture too, so the corners soften with the blur.
      ctx.beginPath();
      ctx.roundRect(m, m, W, H, (RADIUS / photo.h) * H);
      ctx.clip();
      ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, m, m, W, H);
      // Film grain in the photograph itself, baked into the print so it
      // moves, scales, blurs and refracts with the picture. Sized to about
      // 1.2 device px at rest; overlay keeps it strongest in the midtones.
      const lu = Math.min(window.innerHeight, window.innerWidth / 1.5);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cell = Math.max(1, (H / (photo.h * lu * dpr)) * 1.2);
      const gw = Math.ceil(W / cell);
      const gh = Math.ceil(H / cell);
      const gc = document.createElement("canvas");
      gc.width = gw;
      gc.height = gh;
      const gx = gc.getContext("2d")!;
      const id = gx.createImageData(gw, gh);
      for (let k = 0; k < id.data.length; k += 4) {
        const v = 128 + (Math.random() + Math.random() - 1) * PHOTO_GRAIN * 255;
        id.data[k] = id.data[k + 1] = id.data[k + 2] = v;
        id.data[k + 3] = 255;
      }
      gx.putImageData(id, 0, 0);
      ctx.globalCompositeOperation = "overlay";
      ctx.drawImage(gc, m, m, W, H);
      ctx.globalCompositeOperation = "source-over";
      const tex = new THREE.CanvasTexture(cv);
      tex.premultiplyAlpha = true;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = 4;
      return tex;
    })
  );
}

// ---------------------------------------------------------------- page

function ArrivalContent() {
  const t = useTuning({
    aperture: { value: 45, min: 0, max: 200, step: 1 },
    maxBlur: { value: 180, min: 20, max: 600, step: 5 },
    near: { value: -1.7, min: -3, max: -0.5, step: 0.05 },
    recede: { value: 3, min: 1.5, max: 8, step: 0.1 },
    stagger: { value: 0.09, min: 0, max: 0.18, step: 0.005 },
    stiffness: { value: 10, min: 2, max: 200, step: 0.5 },
    damping: { value: 5.5, min: 1, max: 40, step: 0.1 },
    follow: { value: 28, min: 4, max: 400, step: 1 },
    followDamping: { value: 10.5, min: 1, max: 60, step: 0.1 },
    travel: { value: 2200, min: 200, max: 6000, step: 50 },
    commit: { value: 0.25, min: 0.05, max: 0.6, step: 0.01 },
    snapDelay: { value: 0.5, min: 0.04, max: 1.5, step: 0.01 },
    warm: { value: 0.45, min: 0, max: 1, step: 0.01 },
    size: { value: 1, min: 0.6, max: 1.4, step: 0.01 },
    fringe: { value: 0.3, min: 0, max: 0.5, step: 0.01 },
    split: { value: 14, min: 0, max: 30, step: 0.5 },
    bloom: { value: 6, min: 0, max: 20, step: 0.1 },
    halo: { value: 0.5, min: 0, max: 2, step: 0.01 },
    // Page grain inside the canvas, under the type. Off by default now that
    // screenGrain covers the whole screen; kept for comparison.
    filmGrain: { value: 0, min: 0, max: 0.3, step: 0.005 },
    screenGrain: { value: 0.1, min: 0, max: 0.4, step: 0.005 },
    blurGrain: { value: 0.2, min: 0, max: 0.5, step: 0.005 },
    saturate: { value: 0.35, min: 0, max: 1, step: 0.01 },
    glassGrain: { value: 1, min: 0, max: 3, step: 0.05 },
    glass: { value: 1, min: 0, max: 2, step: 0.01 },
    lift: { value: 0.6, min: 0, max: 1.5, step: 0.01 },
    bulge: { value: 0.35, min: 0, max: 2, step: 0.01 },
    refract: { value: 1, min: 0, max: 2, step: 0.01 },
  });

  const [world] = useState(createWorld);
  const [spread, setSpread] = useState(0);
  const [reduced, setReduced] = useState(false);
  const [textures, setTextures] = useState<THREE.Texture[] | null>(null);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [grainTile, setGrainTile] = useState<{ url: string; px: number } | null>(null);
  useEffect(() => {
    const url = makeGrainTile();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- needs the DOM, once
    if (url) setGrainTile({ url, px: 256 / (window.devicePixelRatio || 1) });
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    let live = true;
    let made: THREE.Texture[] = [];
    loadTextures(world.items).then((tx) => {
      made = tx;
      if (live) setTextures(tx);
      else tx.forEach((x) => x.dispose());
    });
    return () => {
      live = false;
      made.forEach((x) => x.dispose());
    };
  }, [world]);

  useEffect(() => bindSpread(world, setSpread), [world]);

  useEffect(() => {
    if (!root) return;
    const on = (e: WheelEvent) => wheel(world, e, t);
    root.addEventListener("wheel", on, { passive: false });
    return () => root.removeEventListener("wheel", on);
  }, [root, world, t]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowRight", "ArrowDown", "PageDown", " "].includes(e.key)) goTo(world, Math.round(world.target) + 1);
      else if (["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key)) goTo(world, Math.round(world.target) - 1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [world]);

  useEffect(() => exposeForDev(world), [world]);

  return (
    <div
      ref={setRoot}
      tabIndex={0}
      aria-label="Arrival: a collage of photographs that arrive from in front of the screen, out of focus, and settle sharp on the page one after another. Scrolling pulls the focus: the current spread sinks deeper into the page as the next arrives, as far as you scroll, and settles on the nearer spread when you stop. Arrow keys move one spread."
      style={{ position: "relative", width: "100vw", height: "100vh", overflow: "hidden", background: "#EFEAE0", color: INK, outline: "none" }}
    >
      <Canvas
        linear
        flat
        orthographic
        camera={{ position: [0, 0, 1000], zoom: 1, near: 0.1, far: 4000 }}
        gl={{ antialias: true, premultipliedAlpha: true }}
        dpr={[1, 2]}
        style={{ position: "absolute", inset: 0 }}
      >
        {textures && <Scene world={world} textures={textures} t={t} reduced={reduced} />}
      </Canvas>

      {/* The plate's apparatus: figure numbers on the prints, and a caption
          line a fixed CAPTION_GAP below the lowest print
          edge. All of it focuses in and out with its spread. */}
      <div ref={(el) => bindLine(world, el)} style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: 0, zIndex: 1 }}>
        {SPREADS[spread].photos.map((p, j) => {
          const a = figAt(spread, j);
          return (
            <span
              key={p.src}
              aria-hidden
              style={{
                ...MICRO,
                position: "absolute",
                left: `calc(50% + ${(a.x * t.size).toFixed(4)} * ${UNIT})`,
                top: `calc(50% + ${(a.y * t.size).toFixed(4)} * ${UNIT})`,
                // Hang off the corner, 4px clear of the print.
                transform: `translate(${a.right ? "-100%" : "0"}, ${a.above ? "calc(-100% - 4px)" : "4px"})`,
              }}
            >
              {figNo(spread, j)}
            </span>
          );
        })}

        <div
          style={{
            position: "absolute",
            left: "50%",
            top: `calc(50% + ${(captionAt(spread) * t.size).toFixed(4)} * ${UNIT} + ${CAPTION_GAP}px)`,
            transform: "translateX(-50%)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <p
            aria-live="polite"
            style={{ margin: 0, fontFamily: DISPLAY, fontWeight: 400, fontSize: 32, lineHeight: 1, letterSpacing: "-0.04em", whiteSpace: "nowrap" }}
          >
            {SPREADS[spread].line}
          </p>
        </div>
      </div>

      <div style={{ ...LABEL, position: "absolute", top: 28, right: 32, textAlign: "right" }}>
        <p style={{ ...LABEL_P, fontSize: 10, opacity: 0.85 }}>23/12/26</p>
        <p style={{ ...LABEL_P, opacity: 0.5 }}>Near and soft</p>
      </div>
      <div style={{ ...LABEL, position: "absolute", left: 32, bottom: 28 }}>
        <p style={{ ...LABEL_P, fontSize: 10, opacity: 0.85 }}>Arrival</p>
        <p style={{ ...LABEL_P, opacity: 0.5 }}>Optics 001 · Focus</p>
      </div>
      <div style={{ ...LABEL, position: "absolute", right: 32, bottom: 28, textAlign: "right" }}>
        <p style={{ ...LABEL_P, opacity: 0.85 }}>
          {String(spread + 1).padStart(2, "0")} / {String(SPREADS.length).padStart(2, "0")}
        </p>
        <p style={{ ...LABEL_P, opacity: 0.5 }}>Scroll for the next spread</p>
      </div>

      {/* Film grain over the whole screen, type and back button included. */}
      {grainTile && (
        <div
          ref={(el) => bindGrain(world, el)}
          aria-hidden
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 60,
            pointerEvents: "none",
            backgroundImage: `url(${grainTile.url})`,
            backgroundSize: `${grainTile.px}px ${grainTile.px}px`,
            imageRendering: "pixelated",
            mixBlendMode: "overlay",
            opacity: t.screenGrain,
          }}
        />
      )}
    </div>
  );
}

function exposeForDev(w: World) {
  if (process.env.NODE_ENV !== "production") (window as unknown as { __arrival: World }).__arrival = w;
}

function bindLine(w: World, el: HTMLElement | null) {
  w.line = el;
}

function bindGrain(w: World, el: HTMLElement | null) {
  w.grain = el;
}

// A tile of signed noise around mid grey, one noise cell per device pixel.
// Drawn with overlay blending, mid grey leaves the screen unchanged, so it
// lightens and darkens the page, prints and type alike.
function makeGrainTile() {
  const n = 256;
  const c = document.createElement("canvas");
  c.width = n;
  c.height = n;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const v = 128 + (Math.random() + Math.random() - 1) * 127;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

function bindSpread(w: World, set: (i: number) => void) {
  w.onSpread = set;
  return () => {
    w.onSpread = null;
  };
}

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
// Micro type for the plate apparatus: smaller than the corner labels.
const MICRO: React.CSSProperties = {
  margin: 0,
  fontFamily: MONO,
  fontSize: 7,
  lineHeight: 1,
  letterSpacing: "0.1em",
  textTransform: "uppercase",
  whiteSpace: "nowrap",
};

export default function Arrival() {
  return (
    <DesktopOnlyLab title="Arrival">
      <ArrivalContent />
    </DesktopOnlyLab>
  );
}
