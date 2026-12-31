// Metric math for the benchmark: pure functions on RGBA pixel arrays. Chromium only rasterizes;
// everything that turns pixels into a number is here, so one module scores every engine and the
// tests can check it without a browser.

const RAD = Math.PI / 180;
const POW25_7 = 25 ** 7;
// sRGB byte -> linear light
const LINEAR = Float64Array.from({ length: 256 }, (_, v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
const labF = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

/** sRGB bytes -> CIELAB under D65. */
export function srgbToLab(r, g, b) {
  const R = LINEAR[r], G = LINEAR[g], B = LINEAR[b];
  const x = labF((R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047), y = labF(R * 0.2126 + G * 0.7152 + B * 0.0722), z = labF((R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/**
 * CIEDE2000 color difference (Sharma, Wu and Dalal 2005), with kL = kC = kH = 1.
 * test/metrics.test.mjs checks it against the 34 reference pairs published with that paper.
 */
export function deltaE00(L1, a1, b1, L2, a2, b2) {
  const meanC7 = ((Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2) ** 7;
  const G = 0.5 * (1 - Math.sqrt(meanC7 / (meanC7 + POW25_7)));
  const ap1 = (1 + G) * a1, ap2 = (1 + G) * a2;
  const C1 = Math.hypot(ap1, b1), C2 = Math.hypot(ap2, b2);
  const hue = (b, a) => (a === 0 && b === 0 ? 0 : (Math.atan2(b, a) / RAD + 360) % 360);
  const h1 = hue(b1, ap1), h2 = hue(b2, ap2);
  const dL = L2 - L1, dC = C2 - C1;
  let dh = 0, hm = h1 + h2;
  if (C1 * C2 !== 0) {
    dh = h2 - h1;
    if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
    if (Math.abs(h1 - h2) <= 180) hm /= 2; else hm = hm < 360 ? (hm + 360) / 2 : (hm - 360) / 2;
  }
  const dH = 2 * Math.sqrt(C1 * C2) * Math.sin((dh / 2) * RAD);
  const Lm = (L1 + L2) / 2, Cm = (C1 + C2) / 2;
  const T = 1 - 0.17 * Math.cos((hm - 30) * RAD) + 0.24 * Math.cos(2 * hm * RAD) + 0.32 * Math.cos((3 * hm + 6) * RAD) - 0.2 * Math.cos((4 * hm - 63) * RAD);
  const Cm7 = Cm ** 7;
  const Rt = -Math.sin(60 * Math.exp(-(((hm - 275) / 25) ** 2)) * RAD) * 2 * Math.sqrt(Cm7 / (Cm7 + POW25_7));
  const Sl = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2);
  const tC = dC / (1 + 0.045 * Cm), tH = dH / (1 + 0.015 * Cm * T);
  return Math.sqrt((dL / Sl) ** 2 + tC * tC + tH * tH + Rt * tC * tH);
}

// Window starts that cover a length, the last one flush with the end
function starts(length, size, step) {
  const at = [];
  for (let p = 0; p + size < length; p += step) at.push(p);
  at.push(length - size);
  return at;
}

/**
 * Mean SSIM (Wang et al. 2004) of two luma planes on a 0-255 scale, over 8 x 8 windows that
 * overlap by half. Images under 8 px on a side use one window of that side.
 */
export function ssim(a, b, width, height) {
  const size = Math.min(8, width, height), n = size * size, C1 = (0.01 * 255) ** 2, C2 = (0.03 * 255) ** 2;
  const xs = starts(width, size, Math.max(1, size >> 1)), ys = starts(height, size, Math.max(1, size >> 1));
  let total = 0;
  for (const y of ys) for (const x of xs) {
    let sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
    for (let yy = y; yy < y + size; yy++) for (let i = yy * width + x, end = i + size; i < end; i++) {
      const p = a[i], q = b[i];
      sa += p; sb += q; saa += p * p; sbb += q * q; sab += p * q;
    }
    const ma = sa / n, mb = sb / n;
    total += ((2 * ma * mb + C1) * (2 * (sab / n - ma * mb) + C2)) / ((ma * ma + mb * mb + C1) * (saa / n - ma * ma + sbb / n - mb * mb + C2));
  }
  return total / (xs.length * ys.length);
}

/** Edge mask: pixels whose Sobel gradient of L* is at least "threshold" L* per pixel. */
function edges(L, width, height, threshold) {
  const mask = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const up = Math.max(0, y - 1) * width, mid = y * width, down = Math.min(height - 1, y + 1) * width;
    for (let x = 0; x < width; x++) {
      const l = Math.max(0, x - 1), r = Math.min(width - 1, x + 1);
      const gx = L[up + r] + 2 * L[mid + r] + L[down + r] - L[up + l] - 2 * L[mid + l] - L[down + l];
      const gy = L[down + l] + 2 * L[down + x] + L[down + r] - L[up + l] - 2 * L[up + x] - L[up + r];
      if (Math.hypot(gx, gy) / 8 >= threshold) mask[mid + x] = 1;
    }
  }
  return mask;
}
const near = (mask, x, y, width, height) => {
  for (let yy = Math.max(0, y - 1); yy <= Math.min(height - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(width - 1, x + 1); xx++) if (mask[yy * width + xx]) return true;
  return false;
};

/**
 * F1 of two edge masks, where an edge pixel counts as matched when the other mask has an edge
 * within one pixel. Two edgeless images agree (1); edges on one side only do not (0).
 */
export function edgeF1(refMask, outMask, width, height) {
  let refEdges = 0, outEdges = 0, refFound = 0, outTrue = 0;
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
    if (refMask[i]) { refEdges++; if (near(outMask, x, y, width, height)) refFound++; }
    if (outMask[i]) { outEdges++; if (near(refMask, x, y, width, height)) outTrue++; }
  }
  if (!refEdges && !outEdges) return 1;
  if (!refFound || !outTrue) return 0;
  const recall = refFound / refEdges, precision = outTrue / outEdges;
  return (2 * precision * recall) / (precision + recall);
}

/** A 5 L* per pixel gradient is a step of about 10 L* between neighbors: a faint but visible edge. */
export const EDGE_THRESHOLD = 5;

/**
 * Wraps an RGBA image for scoring. over(background) flattens it onto white (255) or black (0)
 * once and keeps the RGB bytes, the luma plane and the edge mask of that side. Lab is not kept:
 * three float planes are 200 MB at 4,096 px square, and compare() only needs Lab where two
 * pixels differ.
 */
export function prepare(rgba, width, height) {
  const n = width * height, cache = new Map();
  let opaque = true;
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] !== 255) { opaque = false; break; }
  const flatten = (bg) => {
    const rgb = new Uint8Array(n * 3), luma = new Float32Array(n), L = new Float32Array(n);
    for (let p = 0; p < n; p++) {
      const a = rgba[p * 4 + 3] / 255;
      const r = Math.round(rgba[p * 4] * a + bg * (1 - a)), g = Math.round(rgba[p * 4 + 1] * a + bg * (1 - a)), b = Math.round(rgba[p * 4 + 2] * a + bg * (1 - a));
      rgb[p * 3] = r; rgb[p * 3 + 1] = g; rgb[p * 3 + 2] = b;
      L[p] = srgbToLab(r, g, b)[0];
      luma[p] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    return { rgb, luma, edges: edges(L, width, height, EDGE_THRESHOLD) };
  };
  return { rgba, width, height, opaque, over: (bg) => cache.get(bg) ?? cache.set(bg, flatten(bg)).get(bg) };
}

/**
 * Scores a rendered SVG against its reference; both come from prepare() at the same size.
 * Every metric is taken twice, with both images flattened onto white and onto black, and the
 * headline value is the mean of the two. A white fill where the source is transparent scores
 * zero error on white and a large one on black, so it cannot hide. When both images are fully
 * opaque the two sides are identical and only one is computed.
 *
 * leakPct is the share of fully opaque reference pixels the SVG leaves less than 98% opaque
 * (alpha under 250), as in the Vectorizely scorer. error is the per-pixel ΔE00, averaged over
 * the two backgrounds like the scores, for picking crops.
 */
export function compare(ref, out) {
  const { width, height } = ref, n = width * height;
  const error = new Float32Array(n), both = !(ref.opaque && out.opaque);
  // Lab goes through single precision on its way into ΔE00, so the scores are the same to the
  // last bit as when whole Float32 planes of it were stored.
  const lab = new Float32Array(6);
  const side = (bg) => {
    const a = ref.over(bg), b = out.over(bg);
    let sum = 0;
    for (let p = 0, i = 0; p < n; p++, i += 3) {
      if (a.rgb[i] === b.rgb[i] && a.rgb[i + 1] === b.rgb[i + 1] && a.rgb[i + 2] === b.rgb[i + 2]) continue;
      const p1 = srgbToLab(a.rgb[i], a.rgb[i + 1], a.rgb[i + 2]), p2 = srgbToLab(b.rgb[i], b.rgb[i + 1], b.rgb[i + 2]);
      lab[0] = p1[0]; lab[1] = p1[1]; lab[2] = p1[2]; lab[3] = p2[0]; lab[4] = p2[1]; lab[5] = p2[2];
      const d = deltaE00(lab[0], lab[1], lab[2], lab[3], lab[4], lab[5]);
      sum += d; error[p] += both ? d / 2 : d;
    }
    return { de00: sum / n, ssim: ssim(a.luma, b.luma, width, height), edgeF1: edgeF1(a.edges, b.edges, width, height) };
  };
  const white = side(255), black = both ? side(0) : white;
  let solid = 0, leaks = 0;
  for (let i = 3; i < ref.rgba.length; i += 4) if (ref.rgba[i] === 255) { solid++; if (out.rgba[i] < 250) leaks++; }
  return {
    de00: (white.de00 + black.de00) / 2, de00White: white.de00, de00Black: black.de00,
    ssim: (white.ssim + black.ssim) / 2, ssimWhite: white.ssim, ssimBlack: black.ssim,
    edgeF1: (white.edgeF1 + black.edgeF1) / 2, edgeF1White: white.edgeF1, edgeF1Black: black.edgeF1,
    leakPct: solid ? (100 * leaks) / solid : 0, error,
  };
}

const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi;
const ARITY = { M: 2, L: 2, T: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7 };
/**
 * Anchor points of an SVG: the points you would drag in an editor. Each path contributes one
 * per moveto, lineto, curve or arc (repeated arguments included; closepath adds none), each
 * polygon or polyline one per point, and basic SVG shapes count their equivalent editor anchors
 * (rect, circle, ellipse: 4; line: 2) so engines that emit primitives or pixel-grid rects do
 * not get free zero-anchor geometry on the Pareto frontier. Arc flags written without separators
 * ("a1 1 0 011 1") would miscount; none of the engines here write arcs.
 */
export function countAnchors(svg) {
  let anchors = 0;
  for (const [, , d] of svg.matchAll(/\sd=(["'])(.*?)\1/gs)) for (const [, command, args] of d.matchAll(/([MLHVCSQTA])([^MLHVCSQTAZ]*)/gi)) {
    anchors += Math.floor((args.match(NUMBER) || []).length / ARITY[command.toUpperCase()]);
  }
  for (const [, , points] of svg.matchAll(/\spoints=(["'])(.*?)\1/gs)) anchors += Math.floor((points.match(NUMBER) || []).length / 2);
  for (const [, local] of svg.matchAll(/<(?:[a-z_][\w.-]*:)?(rect|circle|ellipse|line)\b/gi)) anchors += local.toLowerCase() === 'line' ? 2 : 4;
  return anchors;
}

/**
 * Center-crops an RGBA image by at most (scale - 1) pixels per axis so both dimensions are exact
 * integer multiples of scale. Keeping exact integer multiples avoids aspect-ratio stretching when
 * a trace of the downscaled input is rasterized back at the reference size.
 */
export function cropToMultiple(rgba, width, height, scale) {
  if (!Number.isInteger(scale) || scale < 1) throw new Error('scale must be a positive integer');
  const outW = width - (width % scale), outH = height - (height % scale);
  if (outW < scale || outH < scale) throw new Error('image ' + width + 'x' + height + ' is smaller than scale ' + scale);
  if (outW === width && outH === height) return { rgba, width, height };
  const ox = (width - outW) >> 1, oy = (height - outH) >> 1;
  const out = new Uint8Array(outW * outH * 4);
  for (let y = 0; y < outH; y++) {
    const srcStart = ((oy + y) * width + ox) * 4;
    out.set(rgba.subarray(srcStart, srcStart + outW * 4), y * outW * 4);
  }
  return { rgba: out, width: outW, height: outH };
}

/**
 * Exact integer-factor box downscaling in premultiplied alpha. Each output pixel is the exact
 * area average of its scale x scale block in the high-res reference, which guarantees zero
 * half-pixel phase shift, zero Lanczos ringing halos, and no dark fringing on transparent edges.
 */
export function downscaleRgba(rgba, width, height, scale) {
  if (!Number.isInteger(scale) || scale < 2) throw new Error('downscale factor must be an integer >= 2');
  if (width < scale || height < scale || width % scale !== 0 || height % scale !== 0) {
    throw new Error('image ' + width + 'x' + height + ' must be an exact multiple of scale ' + scale);
  }
  const outW = width / scale, outH = height / scale, area = scale * scale;
  const out = new Uint8Array(outW * outH * 4);
  for (let y = 0; y < outH; y++) for (let x = 0; x < outW; x++) {
    let sumA = 0, sumR = 0, sumG = 0, sumB = 0;
    for (let dy = 0; dy < scale; dy++) {
      let p = ((y * scale + dy) * width + x * scale) * 4;
      for (let dx = 0; dx < scale; dx++, p += 4) {
        const a = rgba[p + 3];
        sumA += a; sumR += rgba[p] * a; sumG += rgba[p + 1] * a; sumB += rgba[p + 2] * a;
      }
    }
    const dst = (y * outW + x) * 4;
    out[dst + 3] = Math.round(sumA / area);
    if (sumA > 0) {
      out[dst] = Math.round(sumR / sumA);
      out[dst + 1] = Math.round(sumG / sumA);
      out[dst + 2] = Math.round(sumB / sumA);
    }
  }
  return { rgba: out, width: outW, height: outH };
}

/**
 * The square of "side" px where a per-pixel error map sums highest, as { x, y, side }: the crop
 * the viewer zooms into. Squares start on even coordinates and every second pixel is sampled.
 * A summed-area table gives each square's sum in four lookups; adding its pixels one by one
 * for every position is about 10^11 additions on a 4,096 px image.
 */
export function worstSquare(error, width, height, side) {
  const gw = (width + 1) >> 1, gh = (height + 1) >> 1, stride = gw + 1, span = (side + 1) >> 1;
  const table = new Float64Array(stride * (gh + 1));
  for (let j = 0; j < gh; j++) for (let i = 0, row = 0; i < gw; i++) {
    row += error[2 * j * width + 2 * i];
    table[(j + 1) * stride + i + 1] = table[j * stride + i + 1] + row;
  }
  let best = -1, at = null;
  for (let y = 0; y + side <= height; y += 2) for (let x = 0; x + side <= width; x += 2) {
    const i = x >> 1, j = y >> 1;
    const sum = table[(j + span) * stride + i + span] - table[j * stride + i + span] - table[(j + span) * stride + i] + table[j * stride + i];
    if (sum > best) { best = sum; at = { x, y, side }; }
  }
  return at;
}

export const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;
/** The p-th percentile by nearest rank: the smallest value with at least p% of the values at or under it. */
export const percentile = (values, p) => [...values].sort((a, b) => a - b)[Math.max(0, Math.ceil((p / 100) * values.length) - 1)];
export function median(values) {
  const sorted = [...values].sort((a, b) => a - b), mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Seeded PRNG (mulberry32), so resampling and the set split give the same answer on every run. */
export function random(seed) {
  return () => { let t = (seed += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * 95% percentile bootstrap interval of the mean, resampling images with replacement. Pass
 * per-image differences between two engines to get a paired interval: when it excludes zero,
 * the gap is unlikely to come from which images happened to be in the set.
 */
export function bootstrapMean(values, draws = 10000, seed = 20261129) {
  const next = random(seed), n = values.length, means = new Float64Array(draws);
  for (let d = 0; d < draws; d++) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += values[Math.floor(next() * n)];
    means[d] = sum / n;
  }
  means.sort();
  return [means[Math.floor(draws * 0.025)], means[Math.ceil(draws * 0.975) - 1]];
}
