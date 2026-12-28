// The glass print shader: a photograph under rounded glass, with its focus
// blur in the same pass. First written for Arc Gallery (glass orbs), carried
// to rounded cards and given a lens blur in Arrival, extracted here so any
// R3F card can use it. A screen-space approximation of glass and defocus,
// not traced refraction. See README.md.

export const GLASS_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vWorld;
  void main() {
    vUv = uv;
    vWorld = (modelMatrix * vec4(position, 1.0)).xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Premultiplied, padded print: colour and coverage blur together, so a
// defocused print's edge falls off in its own colours (see PATTERNS.md).
export const GLASS_FRAG = /* glsl */ `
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
  uniform float uColor;
  uniform vec2 uLensWarp;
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
    // A magnification gradient across the card (uLensWarp points toward a
    // lens's centre, scaled by strength): the side facing it is sampled
    // closer in, so it reads larger, and the far side smaller, as through a
    // fisheye. The card's outline is unchanged.
    cu *= 1.0 - dot(cu, uLensWarp);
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
      // Lateral colour (uSplit) on the sharp path too, so a card can take a
      // magnifier's edge fringe while in focus.
      vec4 sr = texture2D(uTex, vUv + shR + uSplit);
      vec4 sg = texture2D(uTex, vUv + shG);
      vec4 sb = texture2D(uTex, vUv + shB - uSplit);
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
    // Colour to black and white: 1 is the photograph's own colour, 0 its
    // luminance only. Before the glass, so the glass shading stays the same.
    float lumC = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(lumC), col, uColor);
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
