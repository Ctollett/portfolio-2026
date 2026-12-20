"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { MutableRefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import Lenis from "lenis";
import * as THREE from "three";
import { DesktopOnlyLab } from "@/components/DesktopOnlyLab";
import type { TuningParam } from "@/components/TuningPanel";

// Glint: a vertical scroll of water photographs under a fixed light at the top
// of the screen. The item at center sharpens and catches the light as a
// star filter on its own bright ripples. Sparkles come from geometry, not a
// timer: each patch of water glints only when its tilt reflects the light to
// the viewer, so they appear and travel as the water moves under the light.
// Everything else softens and sinks into the dark.

const SRCS = ["01", "02", "03", "04", "05", "06"].map((n) => `/glint/${n}.jpg`);
const N = SRCS.length;
const MONO = "'PP Supply Mono', monospace";
const LABEL: React.CSSProperties = {
  fontFamily: MONO,
  fontWeight: 400,
  fontSize: 8,
  letterSpacing: "0.12em",
  textTransform: "uppercase",
  color: "rgb(60,36,28)",
  pointerEvents: "none",
  display: "flex",
  flexDirection: "column",
  gap: 4,
};
const LABEL_P: React.CSSProperties = { margin: 0, whiteSpace: "nowrap" };

// Plate captions, one per photograph, in wheel order.
const PLATES = [
  { title: "Cupped", caption: "Two hands holding sea water at midday" },
  { title: "Glare", caption: "A hand in the shallows, sun on the surface" },
  { title: "Reach", caption: "Fingers drawn across the water in late light" },
  { title: "Surface", caption: "Palms open at the waterline" },
  { title: "Trail", caption: "A hand trailing through the glitter" },
  { title: "Wade", caption: "An arm reaching down toward the light" },
];
const LOOPS = 200; // full turns of virtual scroll; deep enough to feel endless
const IMAGE_ASPECT = 960 / 1200; // width / height of the source images
// Background color from hue (0-360), saturation and lightness (0-100), as
// raw sRGB (the Canvas is linear, so shader values match the page exactly).
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const sat = s / 100;
  const lig = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)];
}
function bgColor(p: { bgHue: number; bgSaturation: number; bgLightness: number }) {
  const rgb = hslToRgb(p.bgHue, p.bgSaturation, p.bgLightness);
  const hex = "#" + rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("");
  return { css: hex, rgb };
}
const GLINT = new THREE.Color(1.0, 0.95, 0.86);
// Card stock: warm off-white edges, a dark warm back.
const EDGE = new THREE.Color(0.85, 0.82, 0.76);
const BACK = new THREE.Color(0.16, 0.15, 0.14);

type Tuning = {
  cardHeight: number;
  wheelRadius: number;
  cornerRadius: number;
  thickness: number;
  shade: number;
  ambient: number;
  sideScale: number;
  sideDepth: number;
  feather: number;
  contactShadow: number;
  bgHue: number;
  bgSaturation: number;
  bgLightness: number;
  gloss: number;
  glossiness: number;
  tint: number;
  aberration: number;
  scrollPerCard: number;
  bend: number;
  focusSpan: number;
  blur: number;
  dim: number;
  highlights: number;
  starSpacing: number;
  contrast: number;
  lightRange: number;
  rayLength: number;
  rays: number;
  bloom: number;
  rayCut: number;
  streakThreshold: number;
  streakLength: number;
  streakStrength: number;
  haze: number;
  glow: number;
  milk: number;
  warmth: number;
  dispersion: number;
  streak: number;
  gain: number;
  lerp: number;
};

// Each card is three pieces sharing one vertex shader: the photo face, the
// back, and an edge strip that follows the rounded outline, so corners stay
// round through the card's thickness. Every piece is bent into a patch of a
// sphere whose radius matches the wheel. Face and back are unit planes scaled
// to W x H (uUnit = 1); the edge strip is built directly in pixels (uUnit = 0).
// Mesh z scale stays 1, so local z is pixels.
const VERT = /* glsl */ `
  uniform vec2 uSize;
  uniform float uSphereR;
  uniform float uBend;
  uniform float uThickness;
  uniform float uZ;
  uniform float uUnit;
  varying vec2 vUv;
  varying vec2 vP;
  varying vec3 vN;
  void main() {
    vUv = uv;
    vec2 p = uUnit > 0.5 ? position.xy * uSize : position.xy;
    vP = p;
    vN = normalize(normalMatrix * normal);
    float z = (position.z + uZ) * uThickness - (p.x * p.x + p.y * p.y) / (2.0 * uSphereR) * uBend;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, z, 1.0);
  }
`;

// Highlight pass: the star filter's input. Nothing is invented here: the
// map holds the photograph's own brightest points, the real sun reflections
// already in the image, the way only the brightest light in a scene is
// bright enough for a star filter to spread.
//   r: highlight energy, for the glow and halation around bright points
//   g: point highlights (brighter than their surroundings), the ray source
//   b: the very brightest points, which also throw long fine streaks
// Each photograph is exposed on its own terms: brightness is measured
// against that photo's highlight level (uLo, the cutoff for its brightest
// `highlights` share of pixels) and its peak (uHi), so a dim photo and one
// that clips to white both give a similar amount of glint.
// As a card comes under the light the exposure rises: the threshold falls
// from pure white to its set value, so the brightest highlights flare
// first and dimmer ones join, and the light sweeps down from the top edge.
const SPARK_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const SPARK_FRAG = /* glsl */ `
  uniform sampler2D uTex;
  uniform float uLo;
  uniform float uHi;
  uniform float uContrast;
  uniform float uPeakR;
  uniform float uDensity;
  uniform float uStreakThreshold;
  uniform float uOn;
  varying vec2 vUv;

  float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

  void main() {
    vec3 c = textureLod(uTex, vUv, 0.0).rgb;
    // Highlights clip per channel, so judge by the brightest channel.
    float L = max(c.r, max(c.g, c.b));
    float Lm = lum(textureLod(uTex, vUv, 2.5).rgb);

    float n = (L - uLo) / max(uHi - uLo, 0.02);
    float thr = mix(1.0, 0.0, smoothstep(0.0, 0.85, uOn));
    float hi = smoothstep(thr, 1.0, n);
    hi *= hi * hi;
    float front = 1.0 - uOn * 1.35;
    hi *= smoothstep(front - 0.15, front + 0.15, vUv.y);

    // Points: highlights standing out from their surroundings, so a broad
    // bright area (sky, skin) glows but doesn't become a wall of rays.
    float pt = hi * smoothstep(uContrast, uContrast + 0.12, L - Lm);
    // One star per glint: only the local peak of each bright spot throws
    // rays (like a single point of light on film), not every pixel of it.
    float peak = 0.0;
    for (int k = 0; k < 8; k++) {
      float a = float(k) * 0.7854;
      vec3 q = textureLod(uTex, vUv + vec2(cos(a), sin(a)) * uPeakR, 0.0).rgb;
      peak = max(peak, max(q.r, max(q.g, q.b)));
    }
    pt *= smoothstep(-0.01, 0.0, L - peak);
    // Photos scattered with many small glints are dimmed per star so every
    // photo reads about equally busy; their faintest stars drop out.
    pt *= uDensity;
    float top = pt * smoothstep(uStreakThreshold, 1.0, n) * smoothstep(0.6, 1.0, uOn);
    gl_FragColor = vec4(hi, pt, top, 1.0);
  }
`;

// Ray pass. Draws star-filter rays from the star points into their own
// target with dense samples, so rays read as continuous, needle-thin lines:
//   r: every star's own rays (upright cross, vertical longest, faint
//      diagonals), length scaling with how bright the star is (rayCut).
//   g: the long fine rays of the rare streak stars.
// Sample softness follows the gap between samples (uLodS, uLod), so rays
// stay continuous at any length or scroll speed.
const STREAK_FRAG = /* glsl */ `
  uniform sampler2D uSparkMap;
  uniform vec2 uShortV;
  uniform vec2 uShortH;
  uniform float uLodS;
  uniform float uCut;
  uniform vec2 uLongV;
  uniform vec2 uLongH;
  uniform float uLod;
  varying vec2 vUv;
  float s(vec2 o, float lod) { return max(textureLod(uSparkMap, vUv + o, lod).g - uCut, 0.0); }
  void main() {
    float shortR = 0.0;
    float compS = exp2(uLodS * 0.9);
    vec2 d1 = (uShortV + uShortH) * 0.22;
    vec2 d2 = (uShortV - uShortH) * 0.22;
    for (int k = 1; k <= 64; k++) {
      float t = float(k) / 64.0;
      // max(): t can round a hair past 1.0 and pow() of a negative is NaN.
      float w = pow(max(1.0 - t, 0.0), 2.0);
      shortR += w * compS * (s(uShortV * t, uLodS) + s(-uShortV * t, uLodS)
                + 0.7 * (s(uShortH * t, uLodS) + s(-uShortH * t, uLodS))
                + 0.25 * (s(d1 * t, uLodS) + s(-d1 * t, uLodS) + s(d2 * t, uLodS) + s(-d2 * t, uLodS)));
    }
    float longR = 0.0;
    float comp = exp2(uLod * 0.8);
    for (int k = 1; k <= 96; k++) {
      float t = float(k) / 96.0;
      float w = pow(max(1.0 - t, 0.0), 1.5);
      longR += w * comp * (textureLod(uSparkMap, vUv + uLongV * t, uLod).b
                + textureLod(uSparkMap, vUv - uLongV * t, uLod).b
                + 0.7 * (textureLod(uSparkMap, vUv + uLongH * t, uLod).b
                       + textureLod(uSparkMap, vUv - uLongH * t, uLod).b));
    }
    gl_FragColor = vec4(shortR * 0.16, longR * 0.35, 0.0, 1.0);
  }
`;

// Card stock for the back and the edge strip: lit from the overhead light
// (top edges bright, bottom edges in shadow), dimmed with the card's distance
// from the front. The back is trimmed to the rounded outline like the face.
const STOCK_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOcc;
  uniform float uSide;
  uniform float uFeather;
  uniform float uDim;
  uniform float uActive;
  uniform vec2 uSize;
  uniform float uCorner;
  uniform float uMask;
  uniform vec3 uBg;
  varying vec2 vP;
  varying vec3 vN;
  void main() {
    vec3 n = normalize(vN);
    if (!gl_FrontFacing) n = -n;
    // Wrap-lit like the face, with the room's color filling the shadow.
    float lam = pow(max((dot(n, normalize(vec3(0.0, 1.0, 0.35))) + 0.6) / 1.6, 0.0), 2.0);
    vec3 c = uColor * mix(uBg * 0.45, vec3(1.0), lam);
    // The front card's contact shadow reaches this card's near edge too,
    // so the edge doesn't stay bright where the face is shaded.
    float edgeDist = uSide > 0.0 ? (uSize.y * 0.5 - vP.y) / uSize.y : (vP.y + uSize.y * 0.5) / uSize.y;
    c *= 1.0 - uOcc * 1.3 * exp(-max(edgeDist, 0.0) / 0.22);
    c = mix(uBg, c, mix(1.0 - uDim, 1.0, uActive));
    // The thin card edge melts into the blur on out-of-focus cards.
    float alpha = uMask > 0.5 ? 1.0 : smoothstep(0.15, 0.7, uActive);
    if (uMask > 0.5) {
      vec2 rq = abs(vP) - (uSize * 0.5 - uCorner);
      float rd = length(max(rq, 0.0)) + min(max(rq.x, rq.y), 0.0) - uCorner;
      alpha = 1.0 - smoothstep(-(0.5 + uFeather * (1.0 - uActive)), 0.5, rd);
    }
    gl_FragColor = vec4(c, alpha);
  }
`;

// The edge strip: a band following the rounded-rect outline, z from -0.5 to
// 0.5 (scaled to the thickness in the shader). Built as separate quads so
// straight sides keep flat normals and corners get smooth radial ones. Sides
// are subdivided so the strip bends with the card.
function edgeGeometry(W: number, H: number, r: number) {
  const hw = W / 2;
  const hh = H / 2;
  const pos: number[] = [];
  const nor: number[] = [];
  type V = [number, number, number, number]; // x, y, nx, ny
  const quad = (a: V, b: V) => {
    const verts: [V, number][] = [[a, -0.5], [b, -0.5], [b, 0.5], [a, -0.5], [b, 0.5], [a, 0.5]];
    for (const [v, z] of verts) {
      pos.push(v[0], v[1], z);
      nor.push(v[2], v[3], 0);
    }
  };
  const side = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number) => {
    const S = 24;
    for (let i = 0; i < S; i++) {
      const t0 = i / S;
      const t1 = (i + 1) / S;
      quad(
        [x0 + (x1 - x0) * t0, y0 + (y1 - y0) * t0, nx, ny],
        [x0 + (x1 - x0) * t1, y0 + (y1 - y0) * t1, nx, ny]
      );
    }
  };
  const arc = (cx: number, cy: number, from: number) => {
    if (r < 0.5) return;
    const S = 12;
    for (let i = 0; i < S; i++) {
      const a0 = from + (i / S) * (Math.PI / 2);
      const a1 = from + ((i + 1) / S) * (Math.PI / 2);
      quad(
        [cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, Math.cos(a0), Math.sin(a0)],
        [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, Math.cos(a1), Math.sin(a1)]
      );
    }
  };
  // Counterclockwise from the right side, so quads face outward.
  side(hw, -(hh - r), hw, hh - r, 1, 0);
  arc(hw - r, hh - r, 0);
  side(hw - r, hh, -(hw - r), hh, 0, 1);
  arc(-(hw - r), hh - r, Math.PI / 2);
  side(-hw, hh - r, -hw, -(hh - r), -1, 0);
  arc(-(hw - r), -(hh - r), Math.PI);
  side(-(hw - r), -hh, hw - r, -hh, 0, -1);
  arc(hw - r, -(hh - r), Math.PI * 1.5);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  return g;
}

const FRAG = /* glsl */ `
  uniform sampler2D uTex;
  uniform sampler2D uSparkMap;
  uniform float uRayLen;
  uniform float uRays;
  uniform float uBloom;
  uniform float uRayCut;
  uniform float uHaze;
  uniform float uGlow;
  uniform float uMilk;
  uniform float uWarm;
  uniform float uDisperse;
  uniform sampler2D uStreakMap;
  uniform float uStreakAmt;
  uniform vec2 uTexel;
  uniform float uActive;
  uniform float uOn;
  uniform float uBlur;
  uniform float uDim;
  uniform float uStreak;
  uniform float uVel;
  uniform float uGain;
  uniform vec3 uGlint;
  uniform vec2 uSize;
  uniform float uCorner;
  uniform float uShade;
  uniform float uAmbient;
  uniform float uFeather;
  uniform float uOcc;
  uniform float uSide;
  uniform vec3 uBg;
  uniform float uAngle;
  uniform float uSphereR;
  uniform float uBend;
  uniform float uGloss;
  uniform float uGlossiness;
  uniform float uTint;
  uniform float uCA;
  varying vec2 vUv;
  varying vec2 vP;
  varying vec3 vN;

  float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

  // Corner radius: signed distance to a rounded rect, in CSS pixels, with a
  // one-pixel antialiased edge. At 0 the corners are square.
  float cornerMask() {
    vec2 rq = abs(vP) - (uSize * 0.5 - uCorner);
    float rd = length(max(rq, 0.0)) + min(max(rq.x, rq.y), 0.0) - uCorner;
    // Out-of-focus cards: the outline softens with the blur, as a defocused
    // object's silhouette does, instead of a sharp cut around soft content.
    float feather = 0.5 + uFeather * (1.0 - uActive);
    return 1.0 - smoothstep(-feather, 0.5, rd);
  }

  void main() {
    // Light comes from the overhead light box: above, slightly in front.
    vec3 lightDir = normalize(vec3(0.0, 1.0, 0.35));
    float mask = cornerMask();

    // Chromatic aberration in full view: red and blue pulled apart radially,
    // strongest at the edges, only on the card under the light.
    vec2 cd = (vUv - 0.5) * uCA * uOn;
    vec3 sharp = vec3(
      texture2D(uTex, vUv + cd).r,
      texture2D(uTex, vUv).g,
      texture2D(uTex, vUv - cd).b
    );

    // Defocus away from center: an 8-tap disk on a mip level, so the blur
    // stays smooth and cheap.
    float b = uBlur * (1.0 - uActive);
    vec3 base = sharp;
    if (b > 0.01) {
      vec3 soft = vec3(0.0);
      float r = exp2(b) * 1.5;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.7854;
        soft += texture2D(uTex, vUv + vec2(cos(a), sin(a)) * r * uTexel, b).rgb;
      }
      base = mix(sharp, soft / 8.0, clamp(b, 0.0, 1.0));
    }
    // Surface normal from the sphere bend, turned with the wheel, so light
    // and sheen change smoothly across each curved card as it rolls.
    vec3 sn = normalize(vec3(vP * uBend / uSphereR, 1.0));
    float ca_ = cos(uAngle);
    float sa_ = sin(uAngle);
    sn = vec3(sn.x, sn.y * ca_ - sn.z * sa_, sn.y * sa_ + sn.z * ca_);

    // Light and shadow. The card is lit by the overhead key light and by
    // the pink room around it (bounce light, the background color). Turning
    // away from the key darkens the card but keeps its color: shadow sinks
    // into the room's tone instead of fading to gray or washing to white.
    // The key falls off smoothly over the bent surface (a soft terminator),
    // normalized so the front card's center keeps its true exposure.
    // Wrap lighting: light rolls smoothly past the point where the surface
    // turns side-on to it (a plain max(dot, 0) leaves a visible crease
    // there). Squared, so it fades out with no edge.
    float wr = 0.6;
    float key = pow(max((dot(sn, lightDir) + wr) / (1.0 + wr), 0.0), 2.0)
              / pow((lightDir.z + wr) / (1.0 + wr), 2.0);
    key = (1.0 - exp(-1.3 * key)) / (1.0 - exp(-1.3));
    vec3 E = mix(uBg, vec3(1.0, 0.98, 0.95) * key, 1.0 - uAmbient);
    // Contact shadow: the front card shades the edge of each neighbor
    // where they meet, softly, strongest one card away.
    float edgeDist = uSide > 0.0 ? 1.0 - vUv.y : vUv.y;
    E *= 1.0 - uOcc * exp(-edgeDist / 0.22);
    base *= mix(vec3(1.0), E, uShade);
    // Depth: distant cards take on a little of the room's air.
    base = mix(uBg, base, mix(1.0 - uDim * 0.35, 1.0, uActive));

    // Glossy coating: the overhead light reflected in the card's curved
    // surface; the sheen slides across a card as it rolls toward or away
    // from the light. A broad soft sheen plus a sharper reflection, tinted
    // with a slight thin-film color shift.
    vec3 halfDir = normalize(normalize(vec3(0.0, 1.0, 0.35)) + vec3(0.0, 0.0, 1.0));
    vec2 dn = sn.xy - halfDir.xy;
    float broad = exp(-dot(dn, dn) / 0.3);
    float sharpLobe = exp(-(dn.x * dn.x) / pow(uGlossiness * 2.5, 2.0) - (dn.y * dn.y) / pow(uGlossiness, 2.0));
    float spec = uGloss * (0.35 * broad + sharpLobe) * mix(0.35, 1.0, uActive);
    vec3 film = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + dn.y * 1.6 + dn.x * 0.8));
    vec3 sheen = mix(vec3(1.0, 0.97, 0.92), film, uTint) * spec;
    base = 1.0 - (1.0 - base) * (1.0 - clamp(sheen, 0.0, 1.0));

    // Glint, read from the highlight map and the ray map: star-filter
    // cores, halation and rays, all from the photograph's real highlights.
    // Two light effects ride on it as the card comes under the light:
    //  - Translucency: the water fills with warm light. Highlights bleed a
    //    golden glow into their surroundings, shadows lift toward a milky
    //    pearl, and the whole card warms (backlit, contre-jour).
    //  - Dispersion: the glints split into a continuous spectrum along the
    //    lens radius, like light through rippled water or a prism, so only
    //    the brightest light carries color fringes. Arrives as the card settles.
    vec3 col = base;
    if (uOn > 0.001) {
      float settle = smoothstep(0.6, 1.0, uOn);
      vec2 rad = vUv - 0.5;
      vec2 dispDir = normalize(rad + vec2(0.0, 1e-4)) * (0.35 + length(rad) * 1.3) * uDisperse * 0.02 * settle;
      vec3 glint = vec3(0.0);
      vec3 wsum = vec3(0.0);
      for (int k = 0; k < 7; k++) {
        float tk = float(k) / 6.0; // 0 violet .. 1 red
        vec3 w = vec3(
          exp(-pow((tk - 0.85) / 0.22, 2.0)) + 0.3 * exp(-pow(tk / 0.12, 2.0)),
          exp(-pow((tk - 0.5) / 0.2, 2.0)),
          exp(-pow((tk - 0.12) / 0.2, 2.0))
        );
        vec2 uv = vUv + dispDir * (tk - 0.5);
        float core = textureLod(uSparkMap, uv, 0.5).g;
        vec4 b1 = textureLod(uSparkMap, uv, 2.0);
        vec4 b2 = textureLod(uSparkMap, uv, 3.8);
        // Halation: broad highlights glow softly, point highlights more.
        float bloom = (0.4 * b1.r + b1.g) + 0.7 * (0.4 * b2.r + b2.g);
        vec4 r = texture2D(uStreakMap, uv);
        float rays = r.r * uRays + r.g * uStreakAmt;
        float e = core * 0.6 + bloom * uBloom + rays;
        glint += w * e;
        wsum += w;
      }
      glint /= wsum;
      // Overlapping light averages back to white, so strengthen the color
      // that dispersion leaves at the edges (the fringes themselves).
      float gm = dot(glint, vec3(0.3333));
      glint = max(vec3(gm) + (glint - vec3(gm)) * (1.0 + 2.0 * settle), 0.0);
      glint *= mix(vec3(1.0), vec3(1.0, 0.9, 0.75), 0.5) * uGlint;

      // Translucent glow: the image's own light, heavily blurred, bleeding
      // warm into its surroundings, plus a creamy veil over bright water.
      vec3 wide = textureLod(uTex, vUv, 5.5).rgb;
      float hl = smoothstep(0.35, 0.9, lum(textureLod(uTex, vUv, 4.0).rgb));
      vec3 warm = vec3(1.0, 0.78, 0.52);
      vec3 glow = warm * (smoothstep(0.3, 0.85, lum(wide)) * uGlow + hl * uHaze);

      // Milky lift and warm cast, growing with the light.
      float lift = uMilk * uOn;
      col = col * (1.0 - lift) + vec3(1.0, 0.93, 0.85) * lift;
      col *= mix(vec3(1.0), vec3(1.06, 0.98, 0.86), uWarm * uOn);

      vec3 add = glint * uGain * uOn + glow * uOn;
      // Compress added light so dense glitter can't blow the image out.
      col += 1.0 - exp(-add);
    }

    gl_FragColor = vec4(min(col, vec3(1.0)), mask);
  }
`;

type SparkPass = {
  target: THREE.WebGLRenderTarget;
  material: THREE.ShaderMaterial;
  scene: THREE.Scene;
  quad: THREE.Mesh;
  cam: THREE.OrthographicCamera;
  streakTarget: THREE.WebGLRenderTarget;
  streakMaterial: THREE.ShaderMaterial;
  streakScene: THREE.Scene;
  streakQuad: THREE.Mesh;
};

// Each photo's brightness: the brightest channel of every pixel at low
// resolution, kept as a grid (for counting glints) and sorted (so any
// highlight share can be read off directly).
type Levels = { grid: Float32Array; sorted: Float32Array; w: number; h: number };
function highlightLevels(img: CanvasImageSource): Levels {
  const w = 120;
  const h = 150;
  const grid = new Float32Array(w * h);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (ctx) {
    ctx.drawImage(img, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    for (let i = 0; i < w * h; i++) grid[i] = Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) / 255;
  }
  return { grid, sorted: grid.slice().sort(), w, h };
}

const levelAt = (l: Levels, q: number) =>
  l.sorted[Math.min(l.sorted.length - 1, Math.max(0, Math.floor(q * l.sorted.length)))];

// Distinct glints in a photo at a highlight share: local peaks (3x3) at or
// above that photo's highlight level.
function countGlints(l: Levels, share: number) {
  const lo = levelAt(l, 1 - share);
  let n = 0;
  for (let y = 1; y < l.h - 1; y++) {
    for (let x = 1; x < l.w - 1; x++) {
      const v = l.grid[y * l.w + x];
      if (v < lo) continue;
      let peak = true;
      for (let j = -1; j <= 1 && peak; j++)
        for (let i = -1; i <= 1; i++) if (l.grid[(y + j) * l.w + x + i] > v) peak = false;
      if (peak) n++;
    }
  }
  return Math.max(n, 1);
}

// Renders the sparkle map for one card (the one under the light).
function renderSparkPass(
  spark: SparkPass,
  gl: THREE.WebGLRenderer,
  o: { tex: THREE.Texture; levels: Levels; density: number; W: number; H: number; vel: number; on: number; p: Tuning }
) {
  const su = spark.material.uniforms;
  su.uTex.value = o.tex;
  su.uLo.value = levelAt(o.levels, 1 - o.p.highlights);
  su.uHi.value = levelAt(o.levels, 0.999);
  su.uDensity.value = o.density;
  su.uPeakR.value = o.p.starSpacing / o.W;
  su.uContrast.value = o.p.contrast;
  su.uStreakThreshold.value = o.p.streakThreshold;
  su.uOn.value = o.on;
  const prev = gl.getRenderTarget();
  gl.setRenderTarget(spark.target);
  gl.render(spark.scene, spark.cam);

  // Long streaks, in card UV units: vertical longest, horizontal shorter.
  // Streaks grow as the card settles under the light.
  const growth = 0.35 + 0.65 * Math.pow(o.on, 1.5);
  const shortPx = o.p.rayLength * o.W * growth;
  const longPx = o.p.streakLength * o.W * growth;
  const stretch = 1 + o.p.streak * o.vel;
  const st = spark.streakMaterial.uniforms;
  st.uShortV.value.set(0, (shortPx * stretch) / o.H);
  st.uShortH.value.set((shortPx * 0.6) / o.W, 0);
  st.uLodS.value = Math.max(0, Math.log2((((shortPx * stretch) / o.H) * 800) / 64 / 1.1));
  st.uCut.value = o.p.rayCut;
  st.uLongV.value.set(0, (longPx * stretch) / o.H);
  st.uLongH.value.set((longPx * 0.65) / o.W, 0);
  // Sample softness follows the gap between samples (in sparkle-map pixels),
  // so streaks stay continuous at any length or scroll speed.
  const gapPx = ((longPx * stretch) / o.H) * 800 / 96;
  st.uLod.value = Math.max(0, Math.log2(gapPx / 1.2));
  gl.setRenderTarget(spark.streakTarget);
  gl.render(spark.streakScene, spark.cam);
  gl.setRenderTarget(prev);
}

// The plate caption follows the wheel like the photographs follow focus:
// sharp when a card is settled under the light, softening and fading as the
// wheel turns, fully soft at the halfway point, where the text swaps unseen,
// then resolving on the next plate.
type CaptionEls = {
  block: HTMLDivElement | null;
  plate: HTMLSpanElement | null;
  title: HTMLSpanElement | null;
  folios: (HTMLButtonElement | null)[];
  shown: number;
};
function updateCaption(c: CaptionEls, f: number, blur: number) {
  const nearest = Math.round(f);
  const index = ((nearest % N) + N) % N;
  if (index !== c.shown && c.plate && c.title) {
    c.shown = index;
    c.plate.textContent = String(index + 1).padStart(2, "0");
    c.title.textContent = PLATES[index].title;
    // Line the label up with its tick (9px pitch, centered column). It moves
    // while fully faded, at the halfway point, so the jump isn't seen.
    if (c.block) c.block.style.transform = `translateY(${((index - (N - 1) / 2) * 9).toFixed(1)}px)`;
    c.folios.forEach((el, i) => el?.setAttribute("aria-current", i === index ? "true" : "false"));
  }
  if (c.block) {
    const k = Math.min(Math.abs(f - nearest) * 2, 1); // 0 settled, 1 halfway
    const e = k * k * (3 - 2 * k);
    c.block.style.opacity = String(1 - e);
    c.block.style.filter = e < 0.01 ? "none" : `blur(${(e * blur).toFixed(2)}px)`;
  }
}

// Glint meter, like the exposure scale in a camera viewfinder. Ticks fill
// from the top down with the glint level of the card under the light (the
// light sweeps down the photo the same way). When the card is fully in
// place (full glint), the star at the top brightens and its rays extend,
// like the viewfinder's focus confirmation.
// The star is drawn like the photos' star-filter glints: two tapered
// hairline rays, the vertical longer.
const METER_TICKS = 14;
type MeterEls = {
  ticks: (HTMLSpanElement | null)[];
  star: SVGSVGElement | null;
  rayV: SVGPolygonElement | null;
  rayH: SVGPolygonElement | null;
  lock: number;
};
function updateMeter(m: MeterEls, level: number) {
  // Locked: the glint is full. It peaks only when the card is centered, so
  // that alone means "in place"; waiting for the scroll to fully stop made
  // the lock arrive long after the glint visibly had (Lenis's slow tail).
  const locked = level > 0.985;
  m.lock += ((locked ? 1 : 0) - m.lock) * 0.18;
  const filled = level * METER_TICKS;
  m.ticks.forEach((el, i) => {
    if (!el) return;
    const k = Math.min(Math.max(filled - i, 0), 1); // partial tick fades in
    el.style.opacity = (0.16 + 0.7 * k).toFixed(3);
  });
  if (m.star) m.star.style.opacity = (0.3 + 0.6 * m.lock).toFixed(3);
  if (m.rayV) m.rayV.style.transform = `scaleY(${(0.55 + 0.45 * m.lock).toFixed(3)})`;
  if (m.rayH) m.rayH.style.transform = `scaleX(${(0.6 + 0.4 * m.lock).toFixed(3)})`;
}

function settled<S extends Record<string, TuningParam>>(schema: S): { [K in keyof S]: number } {
  const out = {} as { [K in keyof S]: number };
  for (const k in schema) out[k] = schema[k].value;
  return out;
}

function Scene({
  t,
  scrollRef,
  velRef,
  glintRef,
  spacingRef,
}: {
  t: Tuning;
  scrollRef: MutableRefObject<number>;
  velRef: MutableRefObject<number>;
  glintRef: MutableRefObject<number>;
  spacingRef: MutableRefObject<number>;
}) {
  const textures = useTexture(SRCS);
  const { size, camera } = useThree();
  const groups = useRef<(THREE.Group | null)[]>([]);
  const tRef = useRef(t);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const levels = useMemo(() => textures.map((tex) => highlightLevels(tex.image as CanvasImageSource)), [textures]);
  // Star density per photo, relative to the least busy photo.
  const density = useMemo(() => {
    const counts = levels.map((l) => countGlints(l, t.highlights));
    const least = Math.min(...counts);
    return counts.map((c) => least / c);
  }, [levels, t.highlights]);

  const materials = useMemo(
    () =>
      textures.map((tex) => {
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.needsUpdate = true;
        const img = tex.image as { width?: number; height?: number } | undefined;
        const w = img?.width ?? 960;
        const h = img?.height ?? 1200;
        return new THREE.ShaderMaterial({
          vertexShader: VERT,
          fragmentShader: FRAG,
          transparent: true,
          uniforms: {
            uSize: { value: new THREE.Vector2(1, 1) },
            uCorner: { value: 0 },
            uThickness: { value: 0 },
            uZ: { value: 0.5 },
            uUnit: { value: 1 },
            uShade: { value: 0 },
            uAmbient: { value: 0.4 },
            uFeather: { value: 0 },
            uOcc: { value: 0 },
            uSide: { value: 1 },
            uBg: { value: new THREE.Color(1, 1, 1) },
            uAngle: { value: 0 },
            uGloss: { value: 0 },
            uGlossiness: { value: 0.14 },
            uTint: { value: 0 },
            uCA: { value: 0 },
            uSphereR: { value: 1000 },
            uBend: { value: 0 },
            uTex: { value: tex },
            uTexel: { value: new THREE.Vector2(1 / w, 1 / h) },
            uActive: { value: 0 },
            uOn: { value: 0 },
            uBlur: { value: 0 },
            uDim: { value: 0 },
            uSparkMap: { value: null },
            uRayLen: { value: 0.35 },
            uRays: { value: 0.5 },
            uBloom: { value: 0.6 },
            uRayCut: { value: 0.05 },
            uHaze: { value: 0 },
            uGlow: { value: 0 },
            uMilk: { value: 0 },
            uWarm: { value: 0 },
            uDisperse: { value: 0 },
            uStreakMap: { value: null },
            uStreakAmt: { value: 1 },
            uStreak: { value: 0 },
            uVel: { value: 0 },
            uGain: { value: 0 },
            uGlint: { value: GLINT },
          },
        });
      }),
    [textures]
  );

  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials]);

  // Back and edge strip: card stock.
  const makeStock = (color: THREE.Color, mask: boolean, z: number, unit: number, side: THREE.Side) =>
    new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: STOCK_FRAG,
      transparent: true,
      side,
      uniforms: {
        uColor: { value: color },
        uDim: { value: 0 },
        uOcc: { value: 0 },
        uSide: { value: 1 },
        uFeather: { value: 0 },
        uActive: { value: 0 },
        uSize: { value: new THREE.Vector2(1, 1) },
        uCorner: { value: 0 },
        uMask: { value: mask ? 1 : 0 },
        uBg: { value: new THREE.Color(1, 1, 1) },
        uSphereR: { value: 1000 },
        uBend: { value: 0 },
        uThickness: { value: 0 },
        uZ: { value: z },
        uUnit: { value: unit },
      },
    });
  const backs = useMemo(() => SRCS.map(() => makeStock(BACK, true, -0.5, 1, THREE.BackSide)), []);
  const edges = useMemo(() => SRCS.map(() => makeStock(EDGE, false, 0, 0, THREE.DoubleSide)), []);
  useEffect(() => () => [...backs, ...edges].forEach((m) => m.dispose()), [backs, edges]);

  // The edge strip depends on the card's size and corner radius.
  const cardH = size.height * t.cardHeight;
  const cardW = cardH * IMAGE_ASPECT;
  const corner = Math.min(t.cornerRadius, cardW / 2, cardH / 2);
  const edgeGeo = useMemo(() => edgeGeometry(cardW, cardH, corner), [cardW, cardH, corner]);
  useEffect(() => () => edgeGeo.dispose(), [edgeGeo]);

  // Sparkle pass: a half-float target with mipmaps (mips give the bloom and
  // the slightly soft ray samples), a full-screen quad, and its own scene.
  const spark = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(640, 800, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    const material = new THREE.ShaderMaterial({
      vertexShader: SPARK_VERT,
      fragmentShader: SPARK_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTex: { value: null },
        uLo: { value: 0.8 },
        uHi: { value: 1 },
        uPeakR: { value: 0.004 },
        uDensity: { value: 1 },
        uContrast: { value: 0 },
        uStreakThreshold: { value: 0.95 },
        uOn: { value: 0 },
      },
    });
    const scene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    scene.add(quad);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const streakTarget = new THREE.WebGLRenderTarget(640, 800, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    const streakMaterial = new THREE.ShaderMaterial({
      vertexShader: SPARK_VERT,
      fragmentShader: STREAK_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uSparkMap: { value: target.texture },
        uShortV: { value: new THREE.Vector2(0, 0) },
        uShortH: { value: new THREE.Vector2(0, 0) },
        uLodS: { value: 0 },
        uCut: { value: 0 },
        uLongV: { value: new THREE.Vector2(0, 0) },
        uLongH: { value: new THREE.Vector2(0, 0) },
        uLod: { value: 0 },
      },
    });
    const streakScene = new THREE.Scene();
    const streakQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), streakMaterial);
    streakQuad.frustumCulled = false;
    streakScene.add(streakQuad);
    return { target, material, scene, quad, cam, streakTarget, streakMaterial, streakScene, streakQuad };
  }, []);
  useEffect(
    () => () => {
      spark.target.dispose();
      spark.material.dispose();
      spark.quad.geometry.dispose();
      spark.streakTarget.dispose();
      spark.streakMaterial.dispose();
      spark.streakQuad.geometry.dispose();
    },
    [spark]
  );

  useFrame((state) => {
    const p = tRef.current;
    const H = size.height * p.cardHeight;
    const W = H * IMAGE_ASPECT;
    const spacing = size.height * p.scrollPerCard; // scroll px per card
    spacingRef.current = spacing;

    // Perspective camera placed so the z = 0 plane maps 1 unit to 1 CSS px:
    // the front card sits at z = 0 and renders at exactly W x H.
    const cam = camera as THREE.PerspectiveCamera;
    const dist = size.height / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    if (Math.abs(cam.position.z - dist) > 0.5) {
      cam.position.set(0, 0, dist);
      cam.updateProjectionMatrix();
    }

    // The wheel: an upright ring turning about the horizontal axis, with a
    // radius set directly by `wheelRadius` (a fraction of screen height);
    // a larger wheel spreads the cards further apart. Scrolling down rolls the
    // front card up toward the light; the next one rises from below.
    const step = (Math.PI * 2) / N;
    const R = size.height * p.wheelRadius;
    const f = scrollRef.current / spacing;
    const vel = Math.min(Math.abs(velRef.current) / 40, 1);
    let litIndex = -1;
    let litOn = 0;

    groups.current.forEach((mesh, i) => {
      if (!mesh) return;
      // Card offset from the front, in cards, wrapped into [-N/2, N/2).
      const d = ((((i - f) % N) + N + N / 2) % N) - N / 2;
      const a = d * step;
      // Depth: cards leaving the front shrink and recede, easing in over the
      // first card of travel, so the front card stands forward.
      const away = Math.min(Math.abs(d), 1);
      const e = away * away * (3 - 2 * away);
      mesh.position.set(0, -R * Math.sin(a), R * Math.cos(a) - R - p.sideDepth * e);
      mesh.rotation.set(a, 0, 0);
      mesh.scale.setScalar(1 - (1 - p.sideScale) * e);
      mesh.visible = Math.cos(a) > 0.02;
      const active = Math.exp(-((d / p.focusSpan) ** 2));
      // Under the light: glint rises as the card nears center and peaks only
      // when it's exactly in place (no plateau), so "full" means "in place"
      // for the meter. None beyond `lightRange` (in card spacings).
      const off = Math.abs(d);
      const k = Math.min(1, off / Math.max(p.lightRange, 1e-4));
      const on = 1 - k * k * (3 - 2 * k);
      const u = materials[i].uniforms;
      u.uActive.value = active;
      u.uOn.value = on;
      if (on > litOn) {
        litOn = on;
        litIndex = i;
      }
      u.uRayLen.value = p.rayLength;
      u.uRays.value = p.rays;
      u.uBloom.value = p.bloom;
      u.uRayCut.value = p.rayCut;
      u.uHaze.value = p.haze;
      u.uGlow.value = p.glow;
      u.uMilk.value = p.milk;
      u.uWarm.value = p.warmth;
      u.uDisperse.value = p.dispersion;
      u.uStreakMap.value = spark.streakTarget.texture;
      u.uStreakAmt.value = p.streakStrength;
      u.uSparkMap.value = spark.target.texture;
      u.uBlur.value = p.blur;
      u.uDim.value = p.dim;
      u.uSphereR.value = R;
      u.uBend.value = p.bend;
      u.uStreak.value = p.streak;
      u.uVel.value = vel;
      u.uGain.value = p.gain;
      u.uSize.value.set(W, H);
      u.uCorner.value = Math.min(p.cornerRadius, W / 2, H / 2);
      u.uThickness.value = p.thickness;
      u.uShade.value = p.shade;
      u.uAmbient.value = p.ambient;
      u.uFeather.value = p.feather;
      // Contact shadow strength: none on the front card, full one card away.
      const ad = Math.abs(d);
      u.uOcc.value = p.contactShadow * Math.min(ad, 1) * Math.min(Math.max(2 - ad, 0), 1);
      u.uSide.value = d >= 0 ? 1 : -1;
      u.uBg.value.setRGB(...bgColor(p).rgb);
      u.uAngle.value = a;
      u.uGloss.value = p.gloss;
      u.uGlossiness.value = p.glossiness;
      u.uTint.value = p.tint;
      u.uCA.value = p.aberration;
      for (const m of [backs[i], edges[i]]) {
        const su = m.uniforms;
        su.uActive.value = active;
        su.uBg.value.setRGB(...bgColor(p).rgb);
        su.uDim.value = p.dim;
        su.uOcc.value = u.uOcc.value;
        su.uSide.value = u.uSide.value;
        su.uFeather.value = p.feather;
        su.uSize.value.set(W, H);
        su.uCorner.value = u.uCorner.value;
        su.uSphereR.value = R;
        su.uBend.value = p.bend;
        su.uThickness.value = p.thickness;
      }
    });

    // Render the sparkle map for the card under the light (only one at a time).
    const lit = litIndex >= 0 ? groups.current[litIndex] : null;
    // Glint level of the card under the light, for the meter.
    glintRef.current = litOn;
    if (lit && litOn > 0.001) {
      renderSparkPass(spark, state.gl, {
        tex: materials[litIndex].uniforms.uTex.value,
        levels: levels[litIndex],
        density: density[litIndex],
        W,
        H,
        vel,
        on: litOn,
        p,
      });
    }


  });

  return (
    <>
      {materials.map((mat, i) => (
        <group
          key={i}
          ref={(g) => {
            groups.current[i] = g;
          }}
        >
          <mesh material={mat} scale={[cardW, cardH, 1]}>
            <planeGeometry args={[1, 1, 32, 32]} />
          </mesh>
          <mesh material={backs[i]} scale={[cardW, cardH, 1]}>
            <planeGeometry args={[1, 1, 32, 32]} />
          </mesh>
          <mesh material={edges[i]} geometry={edgeGeo} />
        </group>
      ))}
    </>
  );
}

function GlintContent() {
  // Settled values. Kept in the tuning schema's shape so the sliders can be
  // brought back by swapping `settled` for `useTuning`.
  const t = settled({
    cardHeight: { value: 0.35, min: 0.3, max: 0.9, step: 0.01 },
    bend: { value: 1.6, min: 0, max: 3.5, step: 0.01 },
    wheelRadius: { value: 0.43, min: 0.25, max: 2.5, step: 0.01 },
    cornerRadius: { value: 19, min: 0, max: 60, step: 1 },
    thickness: { value: 3, min: 0, max: 40, step: 0.5 },
    shade: { value: 1, min: 0, max: 1.5, step: 0.01 },
    ambient: { value: 0.4, min: 0, max: 1, step: 0.01 },
    sideScale: { value: 0.84, min: 0.5, max: 1, step: 0.01 },
    sideDepth: { value: 140, min: 0, max: 600, step: 5 },
    feather: { value: 14, min: 0, max: 60, step: 0.5 },
    contactShadow: { value: 0.35, min: 0, max: 1, step: 0.01 },
    bgHue: { value: 3, min: 0, max: 360, step: 1 },
    bgSaturation: { value: 100, min: 0, max: 100, step: 0.5 },
    bgLightness: { value: 90.6, min: 0, max: 100, step: 0.5 },
    gloss: { value: 0.45, min: 0, max: 1.5, step: 0.01 },
    glossiness: { value: 0.14, min: 0.03, max: 0.5, step: 0.005 },
    tint: { value: 0.35, min: 0, max: 1, step: 0.01 },
    aberration: { value: 0.012, min: 0, max: 0.06, step: 0.001 },
    captionGap: { value: 40, min: 16, max: 240, step: 1 },
    captionBlur: { value: 3, min: 0, max: 16, step: 0.1 },
    scrollPerCard: { value: 1.01, min: 0.15, max: 1.5, step: 0.01 },
    focusSpan: { value: 0.44, min: 0.15, max: 1.5, step: 0.01 },
    blur: { value: 4.3, min: 0, max: 6, step: 0.1 },
    dim: { value: 0.63, min: 0, max: 1, step: 0.01 },
    highlights: { value: 0.017, min: 0.002, max: 0.15, step: 0.001 },
    starSpacing: { value: 4, min: 1, max: 16, step: 0.5 },
    contrast: { value: 0.07, min: 0, max: 0.25, step: 0.005 },
    lightRange: { value: 0.43, min: 0.04, max: 1, step: 0.01 },
    rayLength: { value: 0.155, min: 0, max: 0.6, step: 0.005 },
    rays: { value: 1.37, min: 0, max: 4, step: 0.01 },
    bloom: { value: 1.29, min: 0, max: 4, step: 0.01 },
    rayCut: { value: 0.32, min: 0, max: 1, step: 0.01 },
    streakThreshold: { value: 0.62, min: 0.3, max: 1, step: 0.01 },
    streakLength: { value: 0.34, min: 0.05, max: 1.2, step: 0.01 },
    streakStrength: { value: 1.2, min: 0, max: 4, step: 0.01 },
    haze: { value: 0.31, min: 0, max: 1.5, step: 0.01 },
    glow: { value: 0.35, min: 0, max: 1.5, step: 0.01 },
    milk: { value: 0.145, min: 0, max: 0.5, step: 0.005 },
    warmth: { value: 0.6, min: 0, max: 1.5, step: 0.01 },
    dispersion: { value: 1.2, min: 0, max: 2, step: 0.01 },
    streak: { value: 1.2, min: 0, max: 4, step: 0.1 },
    gain: { value: 0.2, min: 0, max: 12, step: 0.1 },
    snapDelay: { value: 70, min: 20, max: 600, step: 5 },
    snapStiffness: { value: 9.1, min: 1.5, max: 20, step: 0.1 },
    snapDrift: { value: 1.25, min: 0.05, max: 2, step: 0.01 },
    lerp: { value: 0.14, min: 0.02, max: 0.3, step: 0.01 },
  });

  const wrapperRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const captionRef = useRef<CaptionEls>({ block: null, plate: null, title: null, folios: [], shown: -1 });
  const lenisRef = useRef<Lenis | null>(null);
  const captionBlur = useRef(t.captionBlur);
  const snapT = useRef({ delay: t.snapDelay, stiffness: t.snapStiffness, drift: t.snapDrift });
  const springRef = useRef<((target: number) => void) | null>(null);
  const scrollRef = useRef(0);
  const velRef = useRef(0);
  const glintRef = useRef(0);
  const meterRef = useRef<MeterEls>({ ticks: [], star: null, rayV: null, rayH: null, lock: 0 });
  const spacingRef = useRef(1);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    captionBlur.current = t.captionBlur;
    snapT.current = { delay: t.snapDelay, stiffness: t.snapStiffness, drift: t.snapDrift };
  }, [t.captionBlur, t.snapDelay, t.snapStiffness, t.snapDrift]);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const content = contentRef.current;
    if (!wrapper || !content) return;

    // Endless ring: a deep virtual scroll range, started in the middle at a
    // multiple of the full ring so card 0 is in front (PATTERNS: virtual
    // scroll, start in the middle).
    const vh = window.innerHeight;
    const spacing = vh * t.scrollPerCard;
    spacingRef.current = spacing;
    const mid = (LOOPS / 2) * N * spacing;
    content.style.height = `${vh + LOOPS * N * spacing}px`;
    wrapper.scrollTop = mid;
    scrollRef.current = mid;

    const lenis = new Lenis({
      wrapper,
      content,
      smoothWheel: true,
      lerp: reduced ? 1 : t.lerp,
      wheelMultiplier: 0.8,
    });
    lenisRef.current = lenis;

    // Snap: a critically damped spring that takes over from the scroll's
    // current speed. Easing-based snaps (Lenis's lerp or a timed curve)
    // start at their fastest, so the hand-off jolted, even reversing
    // direction in one frame on a short scroll. The spring keeps speed
    // continuous: it decelerates, turns if it must, and settles without
    // overshoot. Its target is the card nearest where the glide would land.
    const spring = { active: false, x: 0, v: 0, target: 0 };
    let lastX = lenis.scroll;
    let lastT = -1;
    let curV = 0; // px/s, measured from frame to frame
    const springTo = (target: number) => {
      if (reduced) {
        lenis.scrollTo(target, { immediate: true, force: true });
        return;
      }
      if (!spring.active) {
        spring.x = lenis.scroll;
        spring.v = curV;
      }
      spring.target = target;
      spring.active = true;
    };
    springRef.current = springTo;
    let snapTimer: ReturnType<typeof setTimeout> | undefined;
    // Let the scroll's own glide play out first; the spring only takes over
    // once it has slowed to a drift, so the wheel stays freely scrollable
    // and the snap is a soft settle, not a pull.
    let waitingToSettle = false;
    const settle = () => {
      waitingToSettle = true;
    };
    lenis.on("scroll", ({ scroll, velocity }: { scroll: number; velocity: number }) => {
      scrollRef.current = scroll;
      velRef.current = velocity;
    });
    // Restart the snap timer on real input only (wheel, touch).
    const onInput = () => {
      spring.active = false; // the hand takes over again
      waitingToSettle = false;
      if (snapTimer) clearTimeout(snapTimer);
      snapTimer = setTimeout(settle, snapT.current.delay);
    };
    wrapper.addEventListener("wheel", onInput, { passive: true });
    wrapper.addEventListener("touchend", onInput, { passive: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const s = spacingRef.current;
      // From the card already being headed for, so repeated presses add up.
      const from = spring.active ? spring.target : lenis.scroll;
      const i = Math.round(from / s) + (e.key === "ArrowDown" ? 1 : -1);
      springTo(i * s);
    };
    window.addEventListener("keydown", onKey);
    wrapper.focus({ preventScroll: true });

    let rafId = requestAnimationFrame(function raf(time: number) {
      const dt = lastT < 0 ? 1 / 60 : Math.min(Math.max((time - lastT) / 1000, 1 / 240), 1 / 30);
      if (spring.active) {
        const w = snapT.current.stiffness;
        spring.v += (-w * w * (spring.x - spring.target) - 2 * w * spring.v) * dt;
        spring.x += spring.v * dt;
        if (Math.abs(spring.x - spring.target) < 0.25 && Math.abs(spring.v) < 4) {
          spring.x = spring.target;
          spring.active = false;
        }
        lenis.scrollTo(spring.x, { immediate: true, force: true });
      }
      lenis.raf(time);
      if (waitingToSettle && Math.abs(curV) < snapT.current.drift * spacingRef.current) {
        waitingToSettle = false;
        const s = spacingRef.current;
        springTo(Math.round(lenis.targetScroll / s) * s);
      }
      curV = (lenis.scroll - lastX) / dt;
      lastX = lenis.scroll;
      lastT = time;
      if (!lenis.isScrolling) velRef.current *= 0.9;
      updateCaption(captionRef.current, lenis.scroll / spacingRef.current, captionBlur.current);
      updateMeter(meterRef.current, glintRef.current);
      rafId = requestAnimationFrame(raf);
    });

    return () => {
      cancelAnimationFrame(rafId);
      if (snapTimer) clearTimeout(snapTimer);
      springRef.current = null;
      window.removeEventListener("keydown", onKey);
      wrapper.removeEventListener("wheel", onInput);
      wrapper.removeEventListener("touchend", onInput);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [t.lerp, t.scrollPerCard, reduced]);

  // Roll the wheel the short way round to photograph i.
  const goTo = (i: number) => {
    const lenis = lenisRef.current;
    if (!lenis) return;
    const s = spacingRef.current;
    const cur = Math.round(lenis.scroll / s);
    const d = ((((i - cur) % N) + N + Math.floor(N / 2)) % N) - Math.floor(N / 2);
    springRef.current?.((cur + d) * s);
  };

  return (
    <div
      ref={wrapperRef}
      tabIndex={0}
      aria-label="Glint: water photographs. Scroll or use the arrow keys to move one under the light."
      style={{
        position: "relative",
        width: "100vw",
        height: "100vh",
        overflowY: "scroll",
        overflowX: "hidden",
        scrollbarWidth: "none",
        background: bgColor(t).css,
        outline: "none",
      }}
    >
      <div ref={contentRef}>
        <div style={{ position: "sticky", top: 0, height: "100vh", overflow: "hidden" }}>
          <Canvas
            linear
            camera={{ fov: 30, position: [0, 0, 1000], near: 1, far: 20000 }}
            style={{ position: "absolute", inset: 0 }}
            // Transparent canvas: the page background shows through, so the
            // color is exact (a canvas clear color would be converted).
            gl={{ antialias: true, alpha: true }}
            dpr={[1, 2]}
          >
            <Suspense fallback={null}>
              <Scene
                t={t}
                scrollRef={scrollRef}
                velRef={velRef}
                glintRef={glintRef}
                spacingRef={spacingRef}
              />
            </Suspense>
          </Canvas>


          {/* Glint meter, left of the front card: fills with the glint, and
              the star at the top glints when the card is fully in place. */}
          <div
            aria-hidden
            style={{
              position: "absolute",
              right: `calc(50% + ${(t.cardHeight * IMAGE_ASPECT * 50).toFixed(3)}vh + ${t.captionGap}px)`,
              top: "50%",
              transform: "translateY(-50%)",
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              gap: 5,
              color: "rgb(60,36,28)",
            }}
          >
            <svg
              ref={(el) => {
                meterRef.current.star = el;
              }}
              width={24}
              height={28}
              viewBox="0 0 15 17"
              style={{ display: "block", marginRight: -8, marginBottom: 8, opacity: 0.3, overflow: "visible" }}
            >
              <polygon
                ref={(el) => {
                  meterRef.current.rayV = el;
                }}
                points="7.5,0 8.05,8.5 7.5,17 6.95,8.5"
                fill="currentColor"
                style={{ transformBox: "fill-box", transformOrigin: "center" }}
              />
              <polygon
                ref={(el) => {
                  meterRef.current.rayH = el;
                }}
                points="1.5,8.5 7.5,9.05 13.5,8.5 7.5,7.95"
                fill="currentColor"
                style={{ transformBox: "fill-box", transformOrigin: "center" }}
              />
            </svg>
            {Array.from({ length: METER_TICKS }, (_, i) => (
              <span
                key={i}
                ref={(el) => {
                  meterRef.current.ticks[i] = el;
                }}
                style={{ display: "block", width: 8, height: 1, background: "currentColor", opacity: 0.16 }}
              />
            ))}
          </div>

          {/* Index: a quiet column of ticks beside the front card, one per
              photograph (the ticks are the navigation), with the current
              plate's number and title in small type. The label softens and
              resolves as the wheel turns, like the photographs' focus. */}
          <figure
            style={{
              position: "absolute",
              // Just right of the front card: half the card width (a
              // fraction of viewport height) past center, plus a gap.
              left: `calc(50% + ${(t.cardHeight * IMAGE_ASPECT * 50).toFixed(3)}vh + ${t.captionGap}px)`,
              top: "50%",
              transform: "translateY(-50%)",
              margin: 0,
              display: "flex",
              alignItems: "center",
              gap: 18,
              color: "rgb(60,36,28)",
            }}
          >
            <nav aria-label="Plates" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              {PLATES.map((plate, i) => (
                <button
                  key={plate.title}
                  ref={(el) => {
                    captionRef.current.folios[i] = el;
                  }}
                  aria-label={`Plate ${i + 1}, ${plate.title}`}
                  aria-current={i === 0 ? "true" : "false"}
                  onClick={() => goTo(i)}
                  className="glint-tick"
                />
              ))}
            </nav>
            <figcaption
              ref={(el) => {
                captionRef.current.block = el as HTMLDivElement | null;
              }}
              aria-live="polite"
              style={{
                display: "flex",
                gap: 10,
                fontFamily: MONO,
                fontSize: 9,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                whiteSpace: "nowrap",
                willChange: "opacity, filter",
              }}
            >
              <span
                ref={(el) => {
                  captionRef.current.plate = el;
                }}
                style={{ fontVariantNumeric: "tabular-nums", opacity: 0.45 }}
              >
                01
              </span>
              <span
                ref={(el) => {
                  captionRef.current.title = el;
                }}
                style={{ opacity: 0.75 }}
              >
                {PLATES[0].title}
              </span>
            </figcaption>
          </figure>
          {/* Labels: metadata stamped on the piece, the lab convention (one
              mono family, small, uppercase, muted), not a title treatment
              competing with the photographs. */}
          <div style={{ ...LABEL, position: "absolute", top: 28, right: 32, textAlign: "right" }}>
            <p style={{ ...LABEL_P, opacity: 0.75 }}>Optics 001</p>
            <p style={{ ...LABEL_P, opacity: 0.45 }}>Focus · Sharp / Soft</p>
          </div>
          <div style={{ ...LABEL, position: "absolute", left: 32, bottom: 28 }}>
            <p style={{ ...LABEL_P, fontSize: 10, opacity: 0.85 }}>Glint</p>
            <p style={{ ...LABEL_P, opacity: 0.45 }}>Star filter on real highlights</p>
          </div>
          <div style={{ ...LABEL, position: "absolute", right: 32, bottom: 28, textAlign: "right" }}>
            <p style={{ ...LABEL_P, opacity: 0.45 }}>Scroll or arrow keys to turn</p>
            <p style={{ ...LABEL_P, opacity: 0.45 }}>06 plates</p>
          </div>

          <style>{`
            .glint-tick {
              all: unset;
              cursor: pointer;
              display: block;
              width: 18px;
              height: 7px;
              position: relative;
            }
            .glint-tick::after {
              content: "";
              position: absolute;
              left: 0;
              top: 3px;
              width: 8px;
              height: 1px;
              background: currentColor;
              opacity: 0.25;
              transition: width 0.4s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.4s;
            }
            .glint-tick:hover::after { opacity: 0.6; }
            .glint-tick[aria-current="true"]::after { width: 16px; opacity: 0.85; }
            .glint-tick:focus-visible { outline: 1px solid currentColor; outline-offset: 2px; }
          `}</style>
        </div>
      </div>
    </div>
  );
}

export default function Glint() {
  return (
    <DesktopOnlyLab title="Glint">
      <GlintContent />
    </DesktopOnlyLab>
  );
}
