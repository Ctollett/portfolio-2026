"use client";

// Glass Card: the shared glass print (lib/optics/glass) on its own. A test
// bed for the tool, not a study: three prints, click one to send it toward
// the lens, near and soft, and click again to bring it back.

import { useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { DesktopOnlyLab } from "@/components/DesktopOnlyLab";
import { GlassCard, thinLens, type GlassCardHandle } from "@/lib/optics/glass";

const CARDS = [
  { src: "/arrival/slate-heron.jpg", x: -230, y: 0, w: 160, h: 240 },
  { src: "/arrival/oxblood-wax-seal.jpg", x: 0, y: 0, w: 200, h: 200 },
  { src: "/arrival/amber-wheat-field.jpg", x: 250, y: 0, w: 240, h: 160 },
];
const NEAR = -0.9;

type Spring = { z: number; v: number; target: number };

function Cards() {
  const refs = useRef<(GlassCardHandle | null)[]>([]);
  const springs = useMemo<Spring[]>(() => CARDS.map(() => ({ z: 0, v: 0, target: 0 })), []);

  useFrame((_, dt) => step(springs, refs.current, Math.min(dt, 1 / 20)));

  return CARDS.map((c, i) => (
    <GlassCard
      key={c.src}
      ref={(h) => setRef(refs.current, i, h)}
      src={c.src}
      width={c.w}
      height={c.h}
      x={c.x}
      y={c.y}
      order={i}
      onClick={() => toggle(springs[i])}
    />
  ));
}

function setRef(list: (GlassCardHandle | null)[], i: number, h: GlassCardHandle | null) {
  list[i] = h;
}

function toggle(s: Spring) {
  s.target = s.target === 0 ? NEAR : 0;
}

// A near-critically damped spring on depth, then the lens: depth scales the
// card and its offset from the centre, and sets its blur.
function step(springs: Spring[], cards: (GlassCardHandle | null)[], dt: number) {
  springs.forEach((s, i) => {
    s.v += (14 * (s.target - s.z) - 7.1 * s.v) * dt;
    s.z += s.v * dt;
    const l = thinLens(s.z);
    // Nearer cards draw over the rest.
    const order = s.z < -0.01 ? 100 + i : i;
    cards[i]?.set({ x: CARDS[i].x * l.scale, y: CARDS[i].y * l.scale, scale: l.scale, blur: l.blur, behind: l.behind, near: l.near, order });
  });
}

function GlassCardDemo() {
  return (
    <div style={{ width: "100vw", height: "100vh", background: "#EFEAE0" }}>
      <Canvas linear flat orthographic camera={{ position: [0, 0, 1000], zoom: 1, near: 0.1, far: 4000 }} dpr={[1, 2]} gl={{ antialias: true, premultipliedAlpha: true }}>
        <Cards />
      </Canvas>
    </div>
  );
}

export default function Page() {
  return (
    <DesktopOnlyLab>
      <GlassCardDemo />
    </DesktopOnlyLab>
  );
}
