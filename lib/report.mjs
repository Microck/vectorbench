// Turns scored rows into results.csv, results.md, viewer.html and run.json.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bootstrapMean, mean, median, percentile } from './metrics.mjs';

export const CATEGORIES = { logo: 'Flat logos and marks', lineart: 'Line art and engravings', illustration: 'Flat illustration', ui: 'UI screenshots and diagrams', poster: 'Posters with text', gradient: 'Gradients and shaded icons', photo: 'Photos', downscaled: 'Downscaled inputs (scored at high-res)', lowq: 'Low-quality JPEGs', small: 'Small icons (48 px or less)', transparent: 'Transparent-background art' };
/** Size buckets, by the longest side of the input image. Results are reported for each, since an engine's quality and above all its time change with the pixel count. */
export const BUCKETS = { '<=256': 'Up to 256 px', '257-1023': '257 to 1,023 px', '>=1024': '1,024 px or more' };
export const sizeBucket = (width, height) => (Math.max(width, height) <= 256 ? '<=256' : Math.max(width, height) < 1024 ? '257-1023' : '>=1024');
/**
 * Where an image's pixels come from. One drawn from an SVG original has exact edges and flat
 * fills at any size, which no upload of a scan, a photo or a screenshot has, so the two kinds
 * are never reported as one group without also being reported apart. Private hidden sets built
 * from local files may set sourceKind directly or omit download altogether.
 */
export const KINDS = { svg: 'drawn from SVG originals', raster: 'raster originals' };
export const sourceKind = (m) => {
  if (m.sourceKind === 'svg' || m.sourceKind === 'raster') return m.sourceKind;
  if (m.download) return /\.svg$/i.test(new URL(m.download).pathname) ? 'svg' : 'raster';
  return 'raster';
};
const CSV = [['image', 'image'], ['category', 'category'], ['engine', 'engine'], ['status', 'status'], ['de00', 'de00'], ['de00_white', 'de00White'], ['de00_black', 'de00Black'], ['ssim', 'ssim'], ['ssim_white', 'ssimWhite'], ['ssim_black', 'ssimBlack'],
  ['edge_f1', 'edgeF1'], ['edge_f1_white', 'edgeF1White'], ['edge_f1_black', 'edgeF1Black'], ['leak_pct', 'leakPct'], ['anchors', 'anchors'], ['bytes', 'bytes'], ['trace_seconds', 'seconds'],
  ['width', 'width'], ['height', 'height'], ['size_bucket', 'bucket'], ['source_kind', 'kind'], ['ref_width', 'refWidth'], ['ref_height', 'refHeight'], ['scale', 'scale']];
const fixed = (v, digits = 4) => v.toFixed(digits);
const html = (text) => String(text).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const count = (v, digits = 0) => v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const times = (ratio) => (ratio >= 1 ? count(ratio, 1) : String(+ratio.toPrecision(2))) + '×'; // 0.0008× must not print as 0.0×
const table = (head, body, align) => [`| ${head.join(' | ')} |`, `|${head.map((_, i) => (i < (align ?? 1) ? '---' : '---:')).join('|')}|`, ...body.map((r) => `| ${r.join(' | ')} |`)].join('\n');

/**
 * Whether the viewer draws an engine's output as tiles. Imported results from hosted tools are
 * scored and charted but not drawn by default: their terms say nothing about republishing the
 * output, and a tile is a picture of it. `tileImported` (--tile-imported) draws them anyway,
 * for a local run whose viewer is not published.
 */
export const showsTiles = (engine, tileImported = false) => !engine.imported || tileImported;

/** Per-engine aggregates over a list of rows. Means carry a bootstrap interval over images. */
function summarize(rows) {
  const of = (key) => rows.map((r) => r[key]);
  return { n: rows.length, failed: rows.filter((r) => r.status !== 'ok').length, de00: mean(of('de00')), de00Median: median(of('de00')), de00Interval: bootstrapMean(of('de00')), de00White: mean(of('de00White')), de00Black: mean(of('de00Black')),
    ssim: mean(of('ssim')), ssimMedian: median(of('ssim')), edgeF1: mean(of('edgeF1')), edgeF1Median: median(of('edgeF1')), leakPct: mean(of('leakPct')), anchors: median(of('anchors')), kb: median(of('bytes')) / 1024 };
}
/** Engines no other engine beats on both cost (lower) and quality error (lower). */
function frontier(points) {
  return new Set(points.filter((p) => !points.some((q) => q !== p && q.cost <= p.cost && q.error <= p.error && (q.cost < p.cost || q.error < p.error))).map((p) => p.id));
}

function markdown(rows, run, manifest, { aggregateOnly = false } = {}) {
  const name = Object.fromEntries(run.engines.map((e) => [e.id, e.name + (e.imported ? ' (imported)' : '')]));
  const color = run.engines.filter((e) => e.set === 'color').map((e) => e.id);
  const by = (engine, keep = () => true) => rows.filter((r) => r.engine === engine && keep(r));
  const ranked = (ids, keep) => ids.map((id) => ({ id, ...summarize(by(id, keep)) })).sort((a, b) => a.de00 - b.de00);
  const interval = ([low, high], digits = 4) => `[${fixed(low, digits)}, ${fixed(high, digits)}]`;
  const out = [];
  const push = (...lines) => out.push(...lines, '');
  const hasScaled = rows.some((r) => r.scale > 1);

  push(`# Vectorizer benchmark results: ${run.set} set`);
  const readmeRef = aggregateOnly ? 'repository README' : '[README](../../README.md)';
  push(`${run.images} images, measured ${run.date.slice(0, 10)}. ΔE00 and leak: lower is better. SSIM and edge F1: higher is better. Every SVG is drawn at its ${hasScaled ? 'high-res reference' : "source's own"} pixel size and scored twice, flattened onto white and onto black; the ΔE00, SSIM and edge F1 columns are the mean of the two. The ${readmeRef} explains the method and the conflict of interest: OpenVector's authors maintain this benchmark.`);
  if (run.only) push(`**Partial run:** only images matching ` + '`' + run.only + '`' + ` (${run.images} of ${run.setImages}).`);

  push('## Run');
  const runMeta = [
    `- Set: ` + '`' + run.set + '`' + `, ${run.setImages} images, digest ` + '`' + run.setDigest + '`',
    ...(run.refDigest ? [`- References digest: ` + '`' + run.refDigest + '`'] : []),
    ...(aggregateOnly ? ['- Privacy mode: aggregate report only (per-image rows, tiles, and references omitted)'] : []),
    `- Renderer: Chromium ${run.chromium} (Playwright ${run.playwright}), Node ${run.node}, ${run.platform}`,
    `- Machine: ${run.cpu}, ${run.memoryGB} GB of memory. Time limit per trace: ${run.timeoutSeconds} s`,
    `- Benchmark commit: ${run.commit ?? 'not recorded'}`,
  ];
  push(...runMeta);
  push(table(['Engine', 'Version', 'Settings', 'Images'], run.engines.map((e) => [name[e.id], e.version, e.settings, by(e.id).length]), 3));
  if (run.skipped.length) push(`**Not run:** ${run.skipped.join('; ')}.`);

  const all = ranked(color);
  const pareto = frontier(all.map((s) => ({ id: s.id, cost: s.anchors, error: s.de00 })));
  // Everything from here to the black-and-white subset ranks the color engines, so a run
  // without one (--engines potrace) skips it.
  if (color.length) {
    const full = (keep) => table(['Engine', 'n', 'Failed', 'ΔE00 mean', '95% CI', 'ΔE00 median', 'SSIM mean', 'SSIM median', 'Edge F1 mean', 'Edge F1 median', 'Leak mean', 'Anchors median', 'KB median'],
      ranked(color, keep).map((s) => [name[s.id], s.n, s.failed, fixed(s.de00), interval(s.de00Interval), fixed(s.de00Median), fixed(s.ssim), fixed(s.ssimMedian), fixed(s.edgeF1), fixed(s.edgeF1Median), fixed(s.leakPct, 3) + '%', count(s.anchors, 1), count(s.kb, 1)]));
    push('## All images');
    push(full());
    push('The interval is a 95% bootstrap interval of the mean over images (10,000 resamples). An engine that fails or times out on an image is scored there as an empty SVG.');

    push('## By size');
    push('Size is the longest side of the source image in pixels. Each group has every column of the table above. Where a group mixes images drawn from SVG originals with raster originals (scans, photos, screenshots), each kind also has its own table: a clean render of a logo is an easier input than an upload of the same size.');
    for (const [bucket, label] of Object.entries(BUCKETS)) {
      const inBucket = (r) => r.bucket === bucket;
      if (!rows.some(inBucket)) continue;
      const images = (keep) => { const n = new Set(rows.filter(keep).map((r) => r.image)).size; return n + (n === 1 ? ' image.' : ' images.'); };
      push(`### ${label}`);
      push(images(inBucket));
      push(full(inBucket));
      const kinds = Object.entries(KINDS).filter(([kind]) => rows.some((r) => inBucket(r) && r.kind === kind));
      if (kinds.length === 1) push(`All of them are ${kinds[0][1]}.`);
      else for (const [kind, kindLabel] of kinds) {
        const ofKind = (r) => inBucket(r) && r.kind === kind;
        push(`#### ${label}, ${kindLabel}`);
        push(images(ofKind));
        push(full(ofKind));
      }
    }

    if (color.includes(run.baseline)) {
      const base = Object.fromEntries(by(run.baseline).map((r) => [r.image, r]));
      push(`## Head to head against ${name[run.baseline]}`);
      push(table(['Engine', 'ΔE00 gap', '95% CI', name[run.baseline] + ' wins', 'Ties', 'Losses', 'SSIM gap', '95% CI', 'Edge F1 gap', '95% CI'], color.filter((id) => id !== run.baseline).map((id) => {
        const pairs = by(id).map((r) => [r, base[r.image]]);
        const gap = (key) => pairs.map(([other, own]) => other[key] - own[key]);
        // A win needs a gap that survives the four decimals shown; anything closer is a tie
        const sign = pairs.map(([other, own]) => Math.sign(Math.round((other.de00 - own.de00) * 1e4)));
        return [name[id], ...['de00', 'ssim', 'edgeF1'].flatMap((key, i) => [(mean(gap(key)) > 0 ? '+' : '') + fixed(mean(gap(key))), interval(bootstrapMean(gap(key))), ...(i ? [] : [1, 0, -1].map((s) => sign.filter((v) => v === s).length))])];
      })));
      push(`Each gap is the other engine minus ${name[run.baseline]}, averaged over the same images (paired). A positive ΔE00 gap, or a negative SSIM or edge F1 gap, favors ${name[run.baseline]}. When the 95% bootstrap interval includes zero, the set cannot tell the two apart on that metric. Wins, ties and losses compare ΔE00 per image at four decimals.`);
    }

    push('## Leaders by category');
    const leader = (keep, key, lowerIsBetter, digits = 4) => {
      const best = color.map((id) => ({ id, value: mean(by(id, keep).map((r) => r[key])) })).sort((a, b) => (lowerIsBetter ? a.value - b.value : b.value - a.value))[0];
      return `${name[best.id]} (${fixed(best.value, digits)}${key === 'leakPct' ? '%' : ''})`;
    };
    push(table(['Category', 'Lowest ΔE00', 'Highest SSIM', 'Highest edge F1', 'Lowest leak'], [['All images', () => true], ...Object.entries(CATEGORIES).map(([category, label]) => [label, (r) => r.category === category])].filter(([, keep]) => rows.some(keep))
      .map(([label, keep]) => [label, leader(keep, 'de00', true), leader(keep, 'ssim', false), leader(keep, 'edgeF1', false), leader(keep, 'leakPct', true, 3)]), 5));
    push('The engine with the best mean on each metric, among the color engines.');

    push('## By category');
    for (const [category, label] of Object.entries(CATEGORIES)) {
      const inCategory = (r) => r.category === category;
      if (!rows.some(inCategory)) continue;
      push(`### ${label}`);
      push(table(['Engine', 'n', 'ΔE00 mean', 'ΔE00 median', 'SSIM mean', 'SSIM median', 'Edge F1 mean', 'Edge F1 median', 'Leak mean', 'Anchors median'],
        ranked(color, inCategory).map((s) => [name[s.id], s.n, fixed(s.de00), fixed(s.de00Median), fixed(s.ssim), fixed(s.ssimMedian), fixed(s.edgeF1), fixed(s.edgeF1Median), fixed(s.leakPct, 3) + '%', count(s.anchors, 1)])));
    }
  }

  const lineart = (r) => r.category === 'lineart';
  if (run.engines.some((e) => e.set === 'bw') && rows.some(lineart)) {
    const subset = (keep) => table(['Engine', 'n', 'ΔE00 on white', 'ΔE00 on black', 'SSIM on white', 'Edge F1 on white', 'Anchors median', 'KB median'], run.engines.map((e) => ({ id: e.id, rows: by(e.id, keep) })).map(({ id, rows: own }) => ({ id, s: summarize(own), ssim: mean(own.map((r) => r.ssimWhite)), f1: mean(own.map((r) => r.edgeF1White)) }))
      .sort((a, b) => a.s.de00White - b.s.de00White).map(({ id, s, ssim, f1 }) => [name[id], s.n, fixed(s.de00White), fixed(s.de00Black), fixed(ssim), fixed(f1), count(s.anchors, 1), count(s.kb, 1)]));
    push('## Black and white subset');
    push(subset(lineart));
    const sizes = Object.keys(BUCKETS).filter((bucket) => rows.some((r) => lineart(r) && r.bucket === bucket));
    if (sizes.length > 1) for (const bucket of sizes) { push(`### Line art, ${BUCKETS[bucket].toLowerCase()}`); push(subset((r) => lineart(r) && r.bucket === bucket)); }
    push('The line art images, with the black-and-white engines next to the color ones. A black-and-white tracer draws ink and leaves the paper clear by design, so it is ranked on white; the black column shows what that costs on a dark page.');
  }

  const clear = new Set(manifest.filter((m) => m.category === 'transparent').map((m) => m.id));
  if (color.length && clear.size) {
    push('## White against black on transparent sources');
    push(table(['Engine', 'n', 'ΔE00 on white', 'ΔE00 on black', 'Leak mean'], ranked(color, (r) => clear.has(r.image)).map((s) => [name[s.id], s.n, fixed(s.de00White), fixed(s.de00Black), fixed(s.leakPct, 3) + '%'])));
    push('An engine that paints an opaque background behind transparent art looks fine on a page of that color and wrong on any other. The gap between the two columns is that cost.');
  }

  if (color.length) {
    push('## Quality against anchor points');
    push(table(['Engine', 'Anchors median', 'KB median', 'ΔE00 mean', 'Edge F1 mean', 'On the frontier'], [...all].sort((a, b) => a.anchors - b.anchors).map((s) => [name[s.id], count(s.anchors, 1), count(s.kb, 1), fixed(s.de00), fixed(s.edgeF1), pareto.has(s.id) ? 'yes' : 'no'])));
    push('An engine is on the frontier when no other engine has both fewer anchor points and lower mean ΔE00. Fewer anchors make an SVG smaller and easier to edit, so low error bought with many times the anchors is a different trade, not a plain win.' + (aggregateOnly ? '' : ' [viewer.html](viewer.html) plots this per category.'));
  }

  // Per-image loss tables name hidden image IDs and scores, so aggregateOnly omits them
  if (!aggregateOnly && color.includes(run.baseline)) {
    const losses = by(run.baseline).map((own) => {
      const rival = rows.filter((r) => r.image === own.image && r.engine !== own.engine && color.includes(r.engine)).sort((a, b) => a.de00 - b.de00)[0];
      return rival && { own, rival, gap: own.de00 - rival.de00 };
    }).filter((l) => l && l.gap > 0).sort((a, b) => b.gap - a.gap);
    push(`## Where ${name[run.baseline]} loses`);
    push(`${name[run.baseline]} has the lowest ΔE00 on ${by(run.baseline).length - losses.length} of ${by(run.baseline).length} images. The largest gaps to the best other engine:`);
    if (losses.length) push(table(['Image', 'Category', name[run.baseline] + ' ΔE00', 'Best other', 'Its ΔE00', 'Gap'], losses.slice(0, 12).map(({ own, rival, gap }) => [own.image, own.category, fixed(own.de00), name[rival.engine], fixed(rival.de00), '+' + fixed(gap)]), 2));
  }

  // A trace that ran to its end or to the limit has a time. One that failed another way stopped
  // early for its own reasons, and an imported SVG was never timed.
  const timed = (r) => r.seconds !== null && r.status !== 'failed';
  if (rows.some(timed)) {
    const groups = [['All images', () => true], ...Object.entries(BUCKETS).map(([bucket, label]) => [label, (r) => r.bucket === bucket])].filter(([, keep]) => rows.some((r) => timed(r) && keep(r)));
    if (groups.length === 2) groups.shift(); // one size only: the two groups are the same images
    const body = groups.flatMap(([label, keep]) => {
      const stats = run.engines.map((e) => ({ id: e.id, own: by(e.id, (r) => timed(r) && keep(r)) })).filter((s) => s.own.length)
        .map(({ id, own }) => ({ id, n: own.length, timedOut: own.filter((r) => r.status === 'timed out').length, ...Object.fromEntries([50, 90, 100].map((p) => ['p' + p, percentile(own.map((r) => r.seconds), p)])) })).sort((a, b) => a.p50 - b.p50);
      const base = stats.find((s) => s.id === run.baseline);
      return stats.map((s) => [label, name[s.id], s.n, s.timedOut, fixed(s.p50, 3), fixed(s.p90, 3), fixed(s.p100, 3), base ? times(s.p50 / base.p50) : '']);
    });
    push('## Trace time');
    push(table(['Size', 'Engine', 'Traces', 'Timed out', 'p50 s', 'p90 s', 'Max s', `p50 against ${name[run.baseline] ?? run.baseline}`], body, 2));
    push(`Wall-clock seconds one engine spent on one image, on the machine named under Run. p50 and p90 are nearest-rank percentiles over the images of the row. A trace stopped at the ${run.timeoutSeconds} s limit counts as ${run.timeoutSeconds} s, so a figure at the limit is a floor; a trace that failed another way has no time and is left out. The last column is the p50 divided by ${name[run.baseline] ?? run.baseline}'s p50 on the same images, next to the seconds it comes from: a large ratio between two times of a few milliseconds is mostly start-up cost. Decoding the image and converting it to PNM for the engines that need it are not timed; starting a command-line engine's process is. The engines run in different runtimes (native, WebAssembly, JavaScript), so times are reported and not ranked.`);
  }

  const failures = rows.filter((r) => r.status !== 'ok');
  if (failures.length) {
    push('## Failures');
    if (aggregateOnly) {
      // Group strictly by (engine, status) count so hidden image IDs never appear in PR comments
      const counts = new Map();
      for (const r of failures) {
        const key = r.engine + '\0' + r.status;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      const summary = [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, total]) => {
        const [eng, status] = key.split('\0');
        return [name[eng], status, total];
      });
      push(table(['Engine', 'Status', 'Count'], summary, 2));
    } else {
      push(table(['Engine', 'Image', 'Status'], failures.map((r) => [name[r.engine], r.image, r.status]), 3));
    }
  }
  return out.join('\n');
}

/**
 * A static page: per-category summary, a quality-against-anchors plot, and for every image a
 * sheet of tiles (tiles/<image>.webp, drawn by bench.mjs) with the whole picture and a zoomed
 * crop per engine.
 */
function viewer(rows, run, manifest, columns, tile) {
  const round = (v, digits) => +v.toFixed(digits);
  const refByImage = Object.fromEntries(rows.map((r) => [r.image, { refW: r.refWidth, refH: r.refHeight, scale: r.scale }]));
  const data = { run, categories: CATEGORIES, tile,
    images: manifest.map((m) => ({ id: m.id, category: m.category, w: m.width, h: m.height, refW: refByImage[m.id]?.refW ?? m.width, refH: refByImage[m.id]?.refH ?? m.height, scale: refByImage[m.id]?.scale ?? 1, kind: KINDS[sourceKind(m)], columns: columns[m.id], title: m.title, author: m.author, license: m.license, source: m.source })),
    rows: rows.map((r) => [r.image, r.engine, r.status, round(r.de00, 4), round(r.ssim, 4), round(r.edgeF1, 4), r.anchors]) };
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vectorizer benchmark: ${html(run.set)} set</title>
<style>
  :root { color-scheme: light; font: 14px/1.45 system-ui, sans-serif; }
  body { margin: 0 auto; padding: 24px; max-width: 1700px; color: #1b1b1f; background: #fff; }
  h1 { font-size: 22px; margin: 0 0 4px; } h2 { font-size: 16px; margin: 24px 0 8px; } h3 { font-size: 14px; margin: 28px 0 2px; }
  p { margin: 4px 0 10px; max-width: 80ch; } a { color: #0b57d0; } .muted { color: #5c5f66; }
  form { display: flex; flex-wrap: wrap; gap: 8px 20px; margin: 16px 0 0; position: sticky; top: 0; background: #fff; padding: 8px 0; border-bottom: 1px solid #dcdde1; }
  label { display: inline-flex; gap: 6px; align-items: center; }
  table { border-collapse: collapse; font-variant-numeric: tabular-nums; margin-bottom: 12px; } th, td { padding: 4px 14px 4px 0; text-align: right; border-bottom: 1px solid #e6e7ea; } th:first-child, td:first-child { text-align: left; }
  .scroll { overflow-x: auto; } .sheet { display: block; max-width: none; }
  .white .sheet { background: #fff; } .black .sheet { background: #000; } .checker .sheet { background: repeating-conic-gradient(#d9dbe0 0% 25%, #fff 0% 50%) 0 0 / 20px 20px; }
  .captions { display: flex; } .captions div { flex: none; box-sizing: border-box; padding: 4px 6px 0 0; font-size: 12px; font-variant-numeric: tabular-nums; }
  svg text { font: 12px system-ui, sans-serif; }
</style>
<h1>Vectorizer benchmark: ${html(run.set)} set</h1>
<p class="muted">${run.images} images, measured ${run.date.slice(0, 10)} in Chromium ${run.chromium}. Each image has two rows of tiles: the whole picture, and a zoom into the square where the engines differ most from the source (outlined in pink). The tiles are drawn from the traced SVGs at the zoom shown, so the lower row shows real vector edges. Numbers are in <a href="results.md">results.md</a> and <a href="results.csv">results.csv</a>.</p>
<form>
  <label>Category <select id="category"></select></label>
  <label>Background <select id="background"><option value="checker">Checkerboard<option value="white">White<option value="black">Black</select></label>
</form>
<div id="summary"></div>
<div id="images"></div>
<script type="application/json" id="data">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>
<script>
const data = JSON.parse(document.getElementById('data').textContent);
const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
const engines = data.run.engines, nameOf = Object.fromEntries(engines.map((e) => [e.id, e.name])), rowOf = {};
for (const [image, engine, status, de00, ssim, f1, anchors] of data.rows) rowOf[image + '/' + engine] = { status, de00, ssim, f1, anchors };
for (const c of Object.keys(data.categories)) if (data.images.some((m) => m.category === c)) $('category').append(el('option', { value: c, textContent: data.categories[c] }));
// Names and attribution come from manifests and engine files: they are shown as text, never parsed as HTML
const esc = (text) => String(text).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

function plot(points) {
  // Quality against anchors: left is leaner, down is closer to the source
  const W = 560, H = 260, pad = 44, right = 130, xs = points.map((p) => Math.log10(Math.max(1, p.anchors))), ys = points.map((p) => p.de00);
  const x0 = Math.min(...xs) - 0.1, x1 = Math.max(...xs) + 0.1, top = Math.max(...ys) || 1;
  const X = (v) => pad + ((v - x0) / (x1 - x0)) * (W - pad - right), Y = (v) => H - pad - (v / top) * (H - pad - 24);
  const dots = points.map((p, i) => '<circle cx="' + X(xs[i]) + '" cy="' + Y(ys[i]) + '" r="4" fill="#0b57d0"/><text x="' + (X(xs[i]) + 7) + '" y="' + (Y(ys[i]) + 4) + '">' + esc(p.name) + '</text>').join('');
  const ticks = [10, 100, 1000, 10000, 100000].filter((t) => Math.log10(t) > x0 && Math.log10(t) < x1).map((t) => '<text x="' + X(Math.log10(t)) + '" y="' + (H - pad + 16) + '" text-anchor="middle">' + t.toLocaleString('en-US') + '</text>').join('');
  return '<svg width="' + W + '" height="' + H + '" role="img" aria-label="Mean delta E against median anchor points"><path d="M' + pad + ' 14V' + (H - pad) + 'H' + (W - right) + '" fill="none" stroke="#8a8d94"/>' + dots + ticks
    + '<text x="' + pad + '" y="' + (H - 6) + '">median anchor points (log scale)</text><text x="4" y="10">mean ΔE00</text><text x="' + (pad - 6) + '" y="' + (Y(top) + 4) + '" text-anchor="end">' + top.toFixed(2) + '</text><text x="' + (pad - 6) + '" y="' + (H - pad + 4) + '" text-anchor="end">0</text></svg>';
}

function render() {
  const category = $('category').value, images = data.images.filter((m) => m.category === category);
  document.body.className = $('background').value;
  const stats = engines.map((e) => { const rows = images.map((m) => rowOf[m.id + '/' + e.id]).filter(Boolean); return rows.length && { name: e.name, n: rows.length, de00: mean(rows.map((r) => r.de00)), ssim: mean(rows.map((r) => r.ssim)), f1: mean(rows.map((r) => r.f1)), anchors: median(rows.map((r) => r.anchors)) }; }).filter(Boolean).sort((a, b) => a.de00 - b.de00);
  $('summary').innerHTML = '<h2>' + data.categories[category] + ', ' + images.length + ' images</h2><table><tr><th>Engine<th>n<th>ΔE00 mean<th>SSIM mean<th>Edge F1 mean<th>Anchors median</tr>'
    + stats.map((s) => '<tr><td>' + esc(s.name) + '<td>' + s.n + '<td>' + s.de00.toFixed(4) + '<td>' + s.ssim.toFixed(4) + '<td>' + s.f1.toFixed(4) + '<td>' + s.anchors.toLocaleString('en-US')).join('') + '</table>' + plot(stats);
  const list = $('images');
  list.replaceChildren();
  for (const m of images) {
    const captions = el('div', { className: 'captions' }, ...m.columns.map((column) => {
      const r = rowOf[m.id + '/' + column];
      const dims = column === 'Reference' && (m.refW !== m.w || m.refH !== m.h) ? m.refW + ' × ' + m.refH + ' px (' + m.scale + '×)' : m.w + ' × ' + m.h + ' px';
      const text = !r ? dims + '<br>' + m.kind.replace(/s$/, '') : r.status !== 'ok' ? r.status + ', scored as an empty SVG' : 'ΔE00 ' + r.de00.toFixed(4) + '<br>SSIM ' + r.ssim.toFixed(4) + '<br>F1 ' + r.f1.toFixed(4) + '<br>' + r.anchors.toLocaleString('en-US') + ' anchors';
      const cell = el('div', { innerHTML: '<b>' + esc(nameOf[column] ?? column) + '</b><br>' + text });
      cell.style.width = data.tile + 'px';
      return cell;
    }));
    const sheet = el('img', { className: 'sheet', src: 'tiles/' + m.id + '.webp', loading: 'lazy', width: data.tile * m.columns.length, height: data.tile * 2, alt: m.id + ': ' + m.columns.map((c) => nameOf[c] ?? c).join(', ') });
    list.append(el('h3', { textContent: m.id }), el('p', { className: 'muted' }, m.title + ', ' + m.author + ', ' + m.license + ' (', /^https?:[/][/]/i.test(m.source) ? el('a', { href: m.source, textContent: 'source' }) : 'source', ')'), el('div', { className: 'scroll' }, sheet, captions));
  }
}
document.querySelector('form').addEventListener('change', render);
render();
</script>
</html>
`;
}

export function writeReport({ outDir, manifest, rows: scored, columns, tile, run, aggregateOnly = false }) {
  const facts = Object.fromEntries(manifest.map((m) => [m.id, { width: m.width, height: m.height, refWidth: m.refWidth ?? m.width, refHeight: m.refHeight ?? m.height, bucket: sizeBucket(m.width, m.height), kind: sourceKind(m) }]));
  const rows = scored.map((r) => {
    const f = facts[r.image];
    const refWidth = r.refWidth ?? f.refWidth;
    const refHeight = r.refHeight ?? f.refHeight;
    return { ...r, ...f, refWidth, refHeight, scale: r.scale ?? +(refWidth / f.width).toFixed(4) };
  });
  // Numbers keep six decimals; text that holds a comma, quote or line break is quoted (RFC 4180)
  const cell = (v) => (typeof v === 'number' && !Number.isInteger(v) ? v.toFixed(6) : /[",\r\n]/.test(v ?? '') ? '"' + v.replaceAll('"', '""') + '"' : v ?? '');
  writeFileSync(join(outDir, 'run.json'), JSON.stringify(run, null, 2) + '\n');
  writeFileSync(join(outDir, 'results.md'), markdown(rows, run, manifest, { aggregateOnly }));
  if (!aggregateOnly) {
    writeFileSync(join(outDir, 'results.csv'), ['set,' + CSV.map(([column]) => column).join(','), ...rows.map((r) => cell(run.set) + ',' + CSV.map(([, key]) => cell(r[key])).join(','))].join('\n') + '\n');
    writeFileSync(join(outDir, 'viewer.html'), viewer(rows, run, manifest, columns, tile));
  }
}
