"use client";

import { useEffect, useImperativeHandle, useMemo, useState } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { GLASS_FRAG, GLASS_VERT } from "./shader";
import { makePrintTexture } from "./texture";

/** How the glass and the defocus look. Defaults are Arrival's tuned values. */
export type GlassLook = {
  /** Strength of the glass shading: rim, tint, sheen. 0 is a bare photo. */
  glass: number;
  /** Barrel magnification toward the middle. */
  bulge: number;
  /** Rim warp and colour fringing at the edge. */
  refract: number;
  /** Drop shadow, as if lifted off the page. Fades as the card defocuses. */
  lift: number;
  /** Fine texture in the glass surface. */
  glassGrain: number;
  /** Warm cast on near cards (scaled by `near`). */
  warm: number;
  /** Chromatic focus difference while defocused. */
  fringe: number;
  /** Lateral colour split while defocused, px. */
  split: number;
  /** Highlights spreading out of focus. */
  bloom: number;
  /** Red-orange halation around defocused highlights. */
  halo: number;
  /** Colour kept rich while defocused. */
  saturate: number;
  /** Film grain on the defocused card, 24fps. */
  blurGrain: number;
};

export const GLASS_DEFAULTS: GlassLook = {
  glass: 0.26,
  bulge: 0.38,
  refract: 0.76,
  lift: 0.09,
  glassGrain: 0.8,
  warm: 0.28,
  fringe: 0.35,
  split: 19.5,
  bloom: 10.8,
  halo: 1.11,
  saturate: 0.65,
  blurGrain: 0.27,
};

/** Values that change while animating. Pass as props, or set every frame
 *  through the ref's `set` without re-rendering React. */
export type GlassLive = {
  /** Centre, px from the middle of the canvas, y up (three.js). */
  x: number;
  y: number;
  /** Size multiplier, 1 at rest (thinLens gives it for depth). */
  scale: number;
  /** Blur radius on screen, px. 0 is sharp. */
  blur: number;
  /** Which side of focus: flips the colour fringe. */
  behind: boolean;
  /** 0..1, how close to the lens (for warmth). */
  near: number;
  opacity: number;
  /** Drives the slow warp in the glass (Arc Gallery used scroll px * 0.0055). */
  wave: number;
  /** Draw order: higher draws over lower. Raise it for a card coming near. */
  order: number;
  /** 1 is the photograph's colour, 0 black and white. Animate it to fade. */
  color: number;
  /** Horizontal and vertical stretch on top of scale, 1 at rest. The photo
   *  stretches with the card, as through a bulging lens. */
  sx: number;
  sy: number;
  /** Lateral colour split, px (red one way, blue the other), applied in or
   *  out of focus, on top of the defocus `split`: a lens's edge fringe. */
  cax: number;
  cay: number;
  /** Magnification gradient across the image, toward (lwx, lwy): that side
   *  reads larger, the far side smaller. Length is the strength (0 to about
   *  0.6). For a fisheye's pull inside each card. */
  lwx: number;
  lwy: number;
};

export type GlassCardHandle = {
  set: (v: Partial<GlassLive & GlassLook>) => void;
  mesh: THREE.Mesh | null;
};

export type GlassCardProps = Partial<GlassLook> &
  Partial<GlassLive> & {
    src: string;
    /** Card size at rest, px. */
    width: number;
    height: number;
    /** Corner radius at rest, px. */
    radius?: number;
    /** The page colour, which the glass rim picks up. */
    page?: THREE.ColorRepresentation;
    /** Blur (px) at which the card reads as fully soft: glass and shadow gone. */
    softAt?: number;
    /** Largest blur, as a fraction of height; sets the texture's margin. */
    pad?: number;
    /** Texture height in texels. Defaults to the card's device-pixel height. */
    resolution?: number;
    /** Grain baked into the photograph, 0..1. */
    photoGrain?: number;
    onClick?: () => void;
    /** Pointer entering (true) or leaving (false) the card itself. */
    onHover?: (over: boolean) => void;
    ref?: React.Ref<GlassCardHandle>;
  };

type State = GlassLook &
  GlassLive & {
    hover: boolean;
    seen: Record<string, unknown>;
    mesh: THREE.Mesh | null;
    vw: number;
    vh: number;
    time: number;
    width: number;
    height: number;
    radius: number;
    softAt: number;
    pad: number;
    page: THREE.Color;
    texH: number;
  };

/**
 * A photograph under rounded glass, in an R3F scene with an orthographic,
 * 1px-per-unit camera (see PATTERNS.md). Drop it in with a src and a size:
 *
 *   <GlassCard src="/arrival/slate-heron.jpg" width={160} height={240} />
 *
 * For near-and-soft motion, feed it thinLens(z) through the ref's `set`.
 */
export function GlassCard(props: GlassCardProps) {
  const { src, width, height, ref, onClick, onHover } = props;
  const pad = props.pad ?? 0.35;
  const dpr = useThree((s) => s.viewport.dpr);
  const resolution = props.resolution ?? Math.min(1024, Math.max(256, Math.round(height * Math.min(dpr, 2))));
  const radius = props.radius ?? Math.round(height * 0.04);
  const photoGrain = props.photoGrain ?? 0.09;
  const [tex, setTex] = useState<THREE.CanvasTexture | null>(null);

  useEffect(() => {
    let live = true;
    let made: THREE.CanvasTexture | null = null;
    makePrintTexture(src, { aspect: width / height, radius: radius / height, pad, resolution, grain: photoGrain, restHeight: height }).then((t) => {
      made = t;
      if (live) setTex(t);
      else t.dispose();
    });
    return () => {
      live = false;
      made?.dispose();
    };
  }, [src, width, height, radius, pad, resolution, photoGrain]);

  // One mutable state per card, read every frame. A prop writes into it only
  // when its value changes, so a re-render never undoes what `set` animated.
  const state = useMemo(() => makeState(), []);
  useEffect(() => {
    syncProps(state, props, { width, height, radius, pad });
  });

  const mesh = useMemo(() => (tex ? makeMesh(tex) : null), [tex]);
  useEffect(() => {
    bindMesh(state, mesh);
    return () => disposeMesh(mesh);
  }, [state, mesh]);

  useImperativeHandle(ref, () => ({ set: (v) => assign(state, v), mesh }), [state, mesh]);

  const size = useThree((s) => s.size);
  useFrame(({ clock }) => frame(state, size.width, size.height, clock.elapsedTime));

  if (!mesh) return null;
  return (
    <primitive
      object={mesh}
      onClick={onClick ? (e: ThreeEvent<MouseEvent>) => hit(e, state, onClick) : undefined}
      onPointerMove={onHover ? (e: ThreeEvent<PointerEvent>) => hover(state, onHover, inside(e, state)) : undefined}
      onPointerOut={onHover ? () => hover(state, onHover, false) : undefined}
    />
  );
}

function makeState(): State {
  return {
    ...GLASS_DEFAULTS,
    x: 0,
    y: 0,
    scale: 1,
    blur: 0,
    behind: false,
    near: 0,
    opacity: 1,
    wave: 0,
    order: 0,
    color: 1,
    sx: 1,
    sy: 1,
    cax: 0,
    cay: 0,
    lwx: 0,
    lwy: 0,
    hover: false,
    seen: {},
    mesh: null,
    vw: 1,
    vh: 1,
    time: 0,
    width: 1,
    height: 1,
    radius: 0,
    softAt: 15,
    pad: 0.35,
    page: new THREE.Color("#EFEAE0"),
    texH: 1,
  };
}

const LOOK_KEYS = Object.keys(GLASS_DEFAULTS) as (keyof GlassLook)[];
const LIVE_KEYS: (keyof GlassLive)[] = ["x", "y", "scale", "blur", "behind", "near", "opacity", "wave", "order", "color", "sx", "sy", "cax", "cay", "lwx", "lwy"];

function syncProps(s: State, p: GlassCardProps, fixed: { width: number; height: number; radius: number; pad: number }) {
  Object.assign(s, fixed);
  for (const k of [...LOOK_KEYS, ...LIVE_KEYS, "softAt" as const]) {
    const v = p[k];
    if (v === undefined || s.seen[k] === v) continue;
    s.seen[k] = v;
    (s as unknown as Record<string, unknown>)[k] = v;
  }
  if (p.page !== undefined && s.seen.page !== p.page) {
    s.seen.page = p.page;
    s.page.set(p.page);
  }
}

// Values set between frames reach the screen in the same frame: the card
// redraws its uniforms at once, whichever useFrame ran first.
function assign(s: State, v: Partial<GlassLive & GlassLook>) {
  Object.assign(s, v);
  if (s.mesh) drive(s.mesh, s, s.vw, s.vh, s.time);
}

function bindMesh(s: State, mesh: THREE.Mesh | null) {
  s.mesh = mesh;
}

function frame(s: State, vw: number, vh: number, time: number) {
  s.vw = vw;
  s.vh = vh;
  s.time = time;
  if (s.mesh) drive(s.mesh, s, vw, vh, time);
}

function makeMesh(tex: THREE.CanvasTexture) {
  const cv = tex.image as HTMLCanvasElement;
  const mat = new THREE.ShaderMaterial({
    vertexShader: GLASS_VERT,
    fragmentShader: GLASS_FRAG,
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
      uBg: { value: new THREE.Vector3() },
      uT: { value: 0 },
      uBlurPx: { value: 0 },
      uLight: { value: new THREE.Vector3() },
      uEye: { value: 1 },
      uShadowDir: { value: new THREE.Vector2(0.4, -0.9) },
      uColor: { value: 1 },
      uLensWarp: { value: new THREE.Vector2() },
    },
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.userData.texH = cv.height;
  return mesh;
}

function disposeMesh(mesh: THREE.Mesh | null) {
  if (!mesh) return;
  mesh.geometry.dispose();
  (mesh.material as THREE.Material).dispose();
}

// The mesh includes the blur margin; only a click on the card itself counts,
// and it stops there so a neighbour's margin underneath doesn't also fire.
function inside(e: ThreeEvent<MouseEvent | PointerEvent>, s: State) {
  if (!e.uv || s.opacity < 0.5) return false;
  const k = 1 / (1 + 2 * s.pad * (s.height / s.width));
  const kh = 1 / (1 + 2 * s.pad);
  return Math.abs(e.uv.x - 0.5) <= k / 2 && Math.abs(e.uv.y - 0.5) <= kh / 2;
}

function hit(e: ThreeEvent<MouseEvent>, s: State, onClick: () => void) {
  if (!inside(e, s)) return;
  e.stopPropagation();
  onClick();
}

function hover(s: State, onHover: (over: boolean) => void, over: boolean) {
  if (s.hover === over) return;
  s.hover = over;
  onHover(over);
}

function clamp01(x: number) {
  return Math.min(Math.max(x, 0), 1);
}

// Everything per frame: size and position, blur, and the shared light.
function drive(mesh: THREE.Mesh, s: State, vw: number, vh: number, time: number) {
  const un = (mesh.material as THREE.ShaderMaterial).uniforms;
  mesh.visible = s.opacity > 0.003;
  if (!mesh.visible) return;
  mesh.renderOrder = s.order;

  const cw = s.width * s.scale * s.sx;
  const ch = s.height * s.scale * s.sy;
  // The texture's margin stretches with the card on each axis.
  const padX = s.pad * s.height * s.scale * s.sx;
  const padY = s.pad * s.height * s.scale * s.sy;
  const qw = cw + padX * 2;
  const qh = ch + padY * 2;
  mesh.position.set(s.x, s.y, 0);
  mesh.scale.set(qw, qh, 1);

  // The blur can't spread past the texture's margin.
  const blurPx = Math.min(s.blur, Math.min(padX, padY) * 0.9);
  const soft = clamp01(blurPx / s.softAt);
  const defocus = clamp01(blurPx / (s.softAt * 3));
  un.uBlurUv.value.set(blurPx / qw, blurPx / qh);
  un.uBlurTex.value = blurPx * (mesh.userData.texH / qh);
  un.uBlurPx.value = blurPx;
  un.uSoft.value = soft;
  un.uNear.value = s.near;
  un.uWarm.value = s.warm;
  un.uAlpha.value = s.opacity;
  un.uFringe.value = s.fringe * (s.behind ? -1 : 1) * soft;
  un.uBloom.value = s.bloom * soft;
  un.uHalo.value = s.halo * soft;
  un.uGlassGrain.value = s.glassGrain * (1 - soft);
  un.uBlurGrain.value = s.blurGrain;
  un.uSaturate.value = s.saturate;
  const frame = Math.floor(time * 24);
  un.uSeed.value.set((frame * 17.31) % 997, (frame * 31.77) % 991);

  un.uRestPx.value.set(s.width, s.height);
  un.uQuadPx.value.set(qw, qh);
  un.uHalfPx.value.set(cw / 2, ch / 2);
  un.uRadiusPx.value = s.radius * s.scale * Math.min(s.sx, s.sy);
  un.uBg.value.set(s.page.r, s.page.g, s.page.b);

  // The light: just past the canvas's top-left corner, a little above it.
  const lx = -vw * 0.55;
  const ly = vh * 0.6;
  un.uLight.value.set(lx, ly, Math.max(vw, vh) * 0.45);
  un.uEye.value = Math.max(vw, vh) * 1.2;
  // Shadows fall away from the light.
  const sx = s.x - lx;
  const sy = s.y - ly;
  const sl = Math.hypot(sx, sy) || 1;
  un.uShadowDir.value.set(sx / sl, sy / sl);

  un.uColor.value = s.color;
  un.uLensWarp.value.set(s.lwx, s.lwy);
  un.uGlass.value = s.glass;
  un.uBulge.value = s.bulge;
  un.uRefract.value = s.refract;
  un.uT.value = s.wave;
  un.uLift.value = s.lift * (1 - soft);
  // Lateral colour: off register along the line from the frame's centre.
  const cl = Math.hypot(s.x, s.y) || 1;
  const sp = s.split * defocus;
  un.uSplit.value.set(((s.x / cl) * sp + s.cax) / qw, ((s.y / cl) * sp + s.cay) / qh);
}
