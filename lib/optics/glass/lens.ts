// Thin-lens depth for near-and-soft motion, as in Arrival. z is log depth:
// 0 is the page (in focus), negative is toward the viewer, positive behind.
// Returns what a GlassCard needs: how much to scale the card and its
// position, how much to blur it, and which side of focus it is on.

export type LensOptions = {
  /** Focus distance, in px. Only the ratio to depth matters. */
  focus?: number;
  /** Blur per unit of defocus, px. Larger is a wider aperture. */
  aperture?: number;
  /** Cap on the blur, px. */
  maxBlur?: number;
  /** The z at which a card counts as fully near (for warmth). */
  nearAt?: number;
};

// Arrival's tuned values.
export const LENS_DEFAULTS = { focus: 1000, aperture: 72, maxBlur: 45, nearAt: -2.3 };

export function thinLens(z: number, o: LensOptions = {}) {
  const { focus, aperture, maxBlur, nearAt } = { ...LENS_DEFAULTS, ...o };
  const d = focus * Math.exp(z);
  const scale = focus / d;
  const blur = Math.min((aperture * Math.abs(d - focus)) / d, maxBlur);
  const k = Math.min(Math.max(z / nearAt, 0), 1);
  return { scale, blur, behind: z > 0, near: k * k * (3 - 2 * k) };
}
