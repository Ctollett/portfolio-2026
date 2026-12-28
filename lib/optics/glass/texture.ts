import * as THREE from "three";

export type PrintTextureOptions = {
  /** Card width / height. The photo is centre-cropped to it. */
  aspect: number;
  /** Corner radius as a fraction of the card's height. */
  radius: number;
  /** Transparent margin on every side, as a fraction of the card's height.
   *  The blur can spread up to this far, so it caps how soft a card gets. */
  pad: number;
  /** Texture height of the card itself, in texels (margin excluded). */
  resolution: number;
  /** Film grain baked into the photograph, 0..1. */
  grain: number;
  /** On-screen card height in CSS px at rest, to size the grain to ~1 device px. */
  restHeight: number;
};

const cache = new Map<string, Promise<HTMLImageElement>>();

function loadImage(src: string) {
  let p = cache.get(src);
  if (!p) {
    p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.src = src;
      img.decode().then(() => resolve(img), reject);
    });
    cache.set(src, p);
  }
  return p;
}

// The photograph cropped to the card, rounded, with grain baked in, drawn
// into a canvas with a transparent margin: premultiplied, with mipmaps, so
// the shader's blur reads colour and coverage together.
export async function makePrintTexture(src: string, o: PrintTextureOptions): Promise<THREE.CanvasTexture> {
  const img = await loadImage(src);
  const H = Math.round(o.resolution);
  const W = Math.round(H * o.aspect);
  const m = Math.round(H * o.pad);
  const ia = img.width / img.height;
  const sw = ia > o.aspect ? img.height * o.aspect : img.width;
  const sh = ia > o.aspect ? img.height : img.width / o.aspect;
  const cv = document.createElement("canvas");
  cv.width = W + m * 2;
  cv.height = H + m * 2;
  const ctx = cv.getContext("2d")!;
  // Rounded in the texture too, so the corners soften with the blur.
  ctx.beginPath();
  ctx.roundRect(m, m, W, H, o.radius * H);
  ctx.clip();
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, m, m, W, H);

  if (o.grain > 0) {
    // Grain in the print itself, so it moves, scales, blurs and refracts with
    // the picture. About 1.2 device px at rest; overlay keeps it in the midtones.
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cell = Math.max(1, (H / (o.restHeight * dpr)) * 1.2);
    const gw = Math.ceil(W / cell);
    const gh = Math.ceil(H / cell);
    const gc = document.createElement("canvas");
    gc.width = gw;
    gc.height = gh;
    const gx = gc.getContext("2d")!;
    const id = gx.createImageData(gw, gh);
    for (let k = 0; k < id.data.length; k += 4) {
      const v = 128 + (Math.random() + Math.random() - 1) * o.grain * 255;
      id.data[k] = id.data[k + 1] = id.data[k + 2] = v;
      id.data[k + 3] = 255;
    }
    gx.putImageData(id, 0, 0);
    ctx.globalCompositeOperation = "overlay";
    ctx.drawImage(gc, m, m, W, H);
    ctx.globalCompositeOperation = "source-over";
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.premultiplyAlpha = true;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  return tex;
}
