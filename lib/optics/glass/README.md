# Glass print

A photograph under rounded glass, for React Three Fiber scenes. The glass
first came from Arc Gallery (as orbs). Arrival carried it to rounded cards
and added a lens blur in the same shader. This module packages both, so any
card can have them without copying the shader.

**What it is:** a screen-space approximation. It moves the image around in a
way that reads as glass and defocus: a barrel bulge, rim warp and colour
fringing, a top-left light with a rim highlight and sheen, a soft shadow,
and a disc blur with bloom, halation and grain. Nothing is ray traced.

**Status:** internal (step 2 of the tools ladder). Used by the `glass-card`
demo. Arrival still has its own copy, to move over once the API has settled.

## Use

The canvas must be orthographic at 1px per unit, linear and flat, or the
sizes and colours are off:

```tsx
<Canvas linear flat orthographic camera={{ position: [0, 0, 1000], zoom: 1 }} dpr={[1, 2]}>
  <GlassCard src="/arrival/slate-heron.jpg" width={160} height={240} />
</Canvas>
```

Positions are px from the middle of the canvas, y up. Any look value
overrides Arrival's tuned defaults (`GLASS_DEFAULTS`):

```tsx
<GlassCard src="..." width={200} height={200} x={-240} glass={0.5} bulge={0.6} />
```

## Near and soft

`thinLens(z)` turns a depth into what the card needs. z = 0 is the page, in
focus. Negative z comes toward the viewer, positive z goes behind the page.
Animate z yourself, for example with a spring, and push the result through
the ref's `set` every frame. That doesn't re-render React:

```tsx
const card = useRef<GlassCardHandle>(null);
useFrame(() => {
  const l = thinLens(z);
  card.current?.set({ x: x0 * l.scale, y: y0 * l.scale, scale: l.scale, blur: l.blur, behind: l.behind, near: l.near, order: z < 0 ? 100 : 0 });
});
```

`app/lab/glass-card/page.tsx` is the smallest working example.

## Props

| Prop | Default | |
|---|---|---|
| `src`, `width`, `height` | required | the image and its size at rest, px |
| `radius` | 4% of height | corner radius at rest, px |
| `x`, `y`, `scale`, `blur`, `behind`, `near`, `opacity`, `wave`, `order`, `color`, `sx`, `sy`, `cax`, `cay`, `lwx`, `lwy` | 0, 0, 1, 0, false, 0, 1, 0, 0, 1, 1, 1, 0, 0, 0, 0 | live values, also settable through `set`. `color` 0 is black and white. `sx`/`sy` stretch the card and its photo per axis. `cax`/`cay` are a colour split in px, in focus or not (a lens's edge fringe). `lwx`/`lwy` pull a magnification gradient across the image toward that direction (a fisheye inside the card) |
| `glass`, `bulge`, `refract`, `lift`, `glassGrain` | 0.26, 0.38, 0.76, 0.09, 0.8 | the glass |
| `fringe`, `split`, `bloom`, `halo`, `saturate`, `blurGrain`, `warm` | 0.35, 19.5, 10.8, 1.11, 0.65, 0.27, 0.28 | the defocus |
| `softAt` | 15 | blur, px, at which the glass and shadow are gone |
| `pad` | 0.35 | blur margin as a fraction of height, which caps the blur |
| `page` | `#EFEAE0` | page colour, picked up at the glass rim |
| `photoGrain` | 0.09 | grain baked into the photograph |
| `resolution` | the card's device-px height | texture height, texels |
| `onClick` | | fires only on the card itself, not its blur margin |
| `onHover` | | `true` when the pointer enters the card itself, `false` when it leaves |

## Limits

- Three.js scenes only. HTML images would need a shared canvas that tracks
  the page's layout (not built).
- One texture per card, sized to the card at rest. A card that grows a lot,
  for example a selected print enlarging, needs a higher `resolution` or it
  softens.
- The light sits at the top-left of the canvas and isn't configurable yet.
- Draw order is manual (`order`). Cards don't sort by depth, which avoids
  flicker where they overlap.
