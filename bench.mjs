#!/usr/bin/env node
// Runs the benchmark: traces every image of a set with every engine, renders the SVGs in the
// pinned headless Chromium, scores them (lib/metrics.mjs) and writes the report (lib/report.mjs).
//
//   node bench.mjs                          the public set, into results/public/
//   node bench.mjs --set <dir> --out <dir>  another set, for example the hidden one
//   node bench.mjs --only 'logo-|photo-'    only images whose id matches
//   node bench.mjs --engines vtracer,potrace
//   node bench.mjs --fresh                  trace again instead of reusing <out>/svg/
//   node bench.mjs --timeout 120            seconds one engine may spend on one image (300)
//   node bench.mjs --tile-imported          also draw imported (hosted) results in the viewer tiles
//
// Traced SVGs are kept in <out>/svg/<engine>/<image>.svg and reused while the image, the engine
// version and its settings stay the same, so a stopped run resumes.
// Publish public SVG outputs with their reports; keep hidden-run outputs outside this repository.
// The viewer shows tiles drawn from the SVGs, in <out>/tiles/.
// SVGs from tools that cannot be scripted go in imported/<engine>/<set name>/<image>.svg with
// an imported/<engine>/engine.json; they are scored like the rest (see README.md).
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { arch, cpus, platform, release, tmpdir, totalmem } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { compare, countAnchors, prepare, worstSquare } from './lib/metrics.mjs';
import { showsTiles, writeReport } from './lib/report.mjs';
import { createTracer } from './lib/trace.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { values: opts } = parseArgs({ options: { set: { type: 'string', default: join(here, 'sets/public') }, out: { type: 'string' }, only: { type: 'string' }, engines: { type: 'string' }, baseline: { type: 'string', default: 'openvector' }, fresh: { type: 'boolean', default: false }, timeout: { type: 'string', default: '300' }, 'tile-imported': { type: 'boolean', default: false } } });
const setDir = resolve(opts.set), setName = basename(setDir), outDir = resolve(opts.out ?? join(here, 'results', setName));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
// Seconds per trace. An engine still running then is killed and counts as failed on that image.
const TIMEOUT = Number(opts.timeout);
if (!(TIMEOUT > 0)) throw new Error('--timeout takes a number of seconds');

// ---- the set -------------------------------------------------------------------------------
const fullManifest = readJson(join(setDir, 'manifest.json'));
for (const m of fullManifest) if (sha256(readFileSync(join(setDir, m.file))) !== m.sha256) throw new Error(m.file + ' does not match the hash in its manifest');
// One digest names the exact set a result was measured on. It is the SHA-256 of the sorted hash
// list, so for the hidden set it equals the SHA-256 of the committed sets/hidden.sha256.
const setDigest = sha256(fullManifest.map((m) => m.sha256).sort().join('\n') + '\n');
const manifest = opts.only ? fullManifest.filter((m) => new RegExp(opts.only).test(m.id)) : fullManifest;
if (!manifest.length) throw new Error('no images to run');

// ---- engines -------------------------------------------------------------------------------
const engines = [], skipped = [];
for (const file of readdirSync(join(here, 'engines')).filter((f) => f.endsWith('.mjs')).sort()) {
  const module = join(here, 'engines', file);
  for (const engine of [(await import(pathToFileURL(module).href)).default].flat()) {
    if (opts.engines && !opts.engines.split(',').includes(engine.id)) continue;
    const version = engine.version();
    if (version) engines.push({ ...engine, version, build: engine.build?.(), module }); else skipped.push(engine.id + ': not installed');
  }
}
const importedRoot = join(here, 'imported');
for (const id of existsSync(importedRoot) ? readdirSync(importedRoot).sort() : []) {
  if (!existsSync(join(importedRoot, id, setName)) || (opts.engines && !opts.engines.split(',').includes(id))) continue;
  const meta = readJson(join(importedRoot, id, 'engine.json'));
  engines.push({ id, set: 'color', version: 'imported', ...meta, imported: join(importedRoot, id, setName) });
}

// ---- trace ---------------------------------------------------------------------------------
// Every trace runs in a worker process (lib/trace.mjs) that is killed at the time limit.
const scratch = mkdtempSync(join(tmpdir(), 'ov-bench-'));
const tracesFile = join(outDir, 'traces.json');
mkdirSync(outDir, { recursive: true });
const traces = existsSync(tracesFile) ? readJson(tracesFile) : {}; // "engine/image" -> { from, seconds, error?, timedOut? }
const runsOn = (engine, m) => engine.set === 'color' || m.category === 'lineart';
const svgPath = (engine, m) => (engine.imported ? join(engine.imported, m.id + '.svg') : join(outDir, 'svg', engine.id, m.id + '.svg'));
const tracer = createTracer(TIMEOUT);
for (const m of manifest) {
  for (const engine of engines) {
    const key = engine.id + '/' + m.id;
    if (engine.imported || !runsOn(engine, m)) continue;
    // What a cached trace was made from. A trace of other input bytes or by another engine
    // build is traced again: reusing it would score the old SVG under the new version's name.
    // So is one that ran into another time limit, which says nothing about this one.
    const from = { input: m.sha256, version: engine.version, settings: engine.settings, build: engine.build };
    const cached = traces[key];
    if (!opts.fresh && cached && JSON.stringify(cached.from) === JSON.stringify(from) && (cached.timedOut ?? TIMEOUT) === TIMEOUT && (cached.error || existsSync(svgPath(engine, m)))) continue;
    rmSync(svgPath(engine, m), { force: true }); // so a failed retrace is not scored with the SVG it replaces
    const result = await tracer.trace({ module: engine.module, id: engine.id, file: join(setDir, m.file), out: svgPath(engine, m), scratch });
    traces[key] = { from, ...result };
    if (result.error) console.log('  ' + key + (result.timedOut ? ' ' : ' failed: ') + result.error);
    writeFileSync(tracesFile, JSON.stringify(traces, null, 1));
  }
  console.log('traced ' + m.id);
}
tracer.close();
rmSync(scratch, { recursive: true, force: true });

// ---- render in Chromium and score ----------------------------------------------------------
/**
 * Runs in the page. Draws an encoded image, or the SVG at a URL, on a width x height canvas and
 * posts its RGBA to the harness. Returns false when there is nothing to draw or the SVG does
 * not load. The decoded picture is kept in the page (null when there is none) for sheet() to
 * draw the viewer tiles from, unless keep is false.
 */
async function rasterize({ base64, mime, url, width, height, keep = true }) {
  let source;
  const kept = (globalThis.kept ??= []);
  if (keep) kept.push(null);
  if (url) {
    source = new Image();
    source.src = url;
    try { await source.decode(); } catch { return false; }
  } else if (base64) {
    // Embedded color profiles are ignored: the engines read raw pixel values, so the reference does too
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    source = await createImageBitmap(new Blob([bytes], { type: mime }), { colorSpaceConversion: 'none' });
    if (source.width !== width || source.height !== height) throw new Error('decoded size ' + source.width + 'x' + source.height + ' is not the manifest size');
  } else return false; // no SVG to draw: an empty tile
  if (keep) kept[kept.length - 1] = source;
  const ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);
  await fetch('/pixels', { method: 'POST', body: ctx.getImageData(0, 0, width, height).data });
  return true;
}

/**
 * Runs in the page. Draws every picture kept since the last call as one WebP sheet for the
 * viewer: a column per picture, the whole image on top and the zoomed crop below it. The sheet
 * keeps transparency, so the viewer can put any background behind it.
 */
async function sheet({ width, height, crop, tile, rasters }) {
  const kept = globalThis.kept;
  globalThis.kept = [];
  const canvas = new OffscreenCanvas(tile * kept.length, tile * 2), ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  const fit = tile / Math.max(width, height), zoom = tile / crop.side;
  kept.forEach((source, i) => {
    if (!source) return;
    const w = width * fit, h = height * fit, x = i * tile + (tile - w) / 2, y = (tile - h) / 2;
    ctx.save();
    // Source bitmaps keep their pixels when enlarged; SVGs are redrawn as vectors at the zoom
    ctx.imageSmoothingEnabled = !(i < rasters && fit > 1);
    ctx.drawImage(source, x, y, w, h);
    ctx.strokeStyle = '#e5008a';
    ctx.strokeRect(Math.round(x + crop.x * fit) + 0.5, Math.round(y + crop.y * fit) + 0.5, Math.round(crop.side * fit), Math.round(crop.side * fit));
    ctx.beginPath();
    ctx.rect(i * tile, tile, tile, tile);
    ctx.clip();
    ctx.imageSmoothingEnabled = i >= rasters;
    ctx.drawImage(source, i * tile - crop.x * zoom, tile - crop.y * zoom, width * zoom, height * zoom);
    ctx.restore();
  });
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: 0.78 })).arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

const TILE = 180;
// Per SVG. A trace of several million paths can hold Chromium for many minutes or run it out of
// memory; a file it cannot draw in this time is scored as an empty SVG, like one it cannot parse.
const RENDER_TIMEOUT_MS = 120_000;
// An SVG over this size is not drawn either. Chromium's memory grows with the file: on a 227 MB
// trace of a scanned engraving it passed 6 GB, and the 8 GB machine swapped until the run was
// stopped. A fixed size gives the same verdict on every machine, where running out of memory
// would not. The largest SVG it has drawn here was 92 MB.
const MAX_SVG_BYTES = 100e6;
mkdirSync(join(outDir, 'tiles'), { recursive: true });
// Chromium fetches each SVG from, and posts the pixels it drew to, a server in this process.
// Neither fits through the DevTools protocol: a message of about 100 MB makes the browser drop
// the connection, and a 4,096 px image is 67 MB of pixels before any encoding.
let serving = '', received = () => {}; // the SVG on offer, and who gets the next posted pixels
const server = createServer((req, res) => {
  if (req.method === 'POST') {
    const body = Buffer.allocUnsafe(Number(req.headers['content-length']));
    let at = 0;
    req.on('data', (chunk) => { chunk.copy(body, at); at += chunk.length; }).on('end', () => { res.end(); received(body); });
  } else if (req.url.startsWith('/svg')) res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' }).end(serving);
  else res.end('<!doctype html><title>bench</title>'); // the page the harness draws in
}).listen(0, '127.0.0.1');
await once(server, 'listening');
/** SVGs with a size but no viewBox (AutoTrace, ImageTracer.js) get one, so they scale. */
function scalable(svg) {
  if (/viewBox\s*=/.test(svg)) return svg;
  const w = svg.match(/<svg[^>]*\swidth=["']([\d.]+)/), h = svg.match(/<svg[^>]*\sheight=["']([\d.]+)/);
  return w && h ? svg.replace('<svg', '<svg viewBox="0 0 ' + w[1] + ' ' + h[1] + '"') : svg;
}
let chromiumServer, browser, page;
/**
 * Starts Chromium, for every image and again after an SVG it could not draw. Chromium frees a
 * large SVG late, so a few images in a row can run a machine out of memory, and a page stuck
 * in an SVG takes no more work. The old browser is killed, not asked to close: it may not be
 * listening.
 */
async function openPage() {
  await chromiumServer?.kill();
  chromiumServer = await chromium.launchServer();
  browser = await chromium.connect(chromiumServer.wsEndpoint());
  page = await browser.newPage();
  await page.goto('http://127.0.0.1:' + server.address().port);
}
class RenderFailure extends Error {}
/** Draws a job (see rasterize) and returns its RGBA, or null. An SVG that Chromium does not finish, or dies on, throws a RenderFailure naming "key". */
async function pixels(job, width, height, key) {
  const posted = new Promise((resolve) => { received = resolve; });
  const drawing = page.evaluate(rasterize, { ...job, width, height });
  if (!job.url) return (await drawing) ? posted : null;
  let timer;
  try {
    return (await Promise.race([drawing, new Promise((_, reject) => { timer = setTimeout(() => reject(new RenderFailure('render timed out')), RENDER_TIMEOUT_MS); })])) ? await posted : null;
  } catch (error) {
    drawing.catch(() => {}); // still pending after a timeout: it rejects when the browser is killed
    if (!(error instanceof RenderFailure)) console.log('  ' + key + ' does not render: ' + String(error.message).split('\n')[0].slice(0, 200));
    throw Object.assign(error instanceof RenderFailure ? error : new RenderFailure('does not render'), { key });
  } finally { clearTimeout(timer); }
}
const rows = [], columns = {}; // columns: what each tile column of an image's sheet shows
const unrenderable = new Map(); // "engine/image" -> the status of an SVG Chromium could not draw
const encoded = (file) => ({ base64: readFileSync(join(setDir, file)).toString('base64'), mime: file.endsWith('.png') ? 'image/png' : 'image/jpeg' });
/** Scores every engine on one image, draws its sheet of tiles and returns its rows. */
async function score(m) {
  const scored = [];
  // A recompressed copy is scored against the clean image it was made from, flattened onto
  // white as the JPEG was, so reproducing compression artifacts counts as error. The viewer
  // shows both: what the engines were given, and what they are scored against.
  columns[m.id] = m.reference ? ['Input', 'Reference'] : ['Source'];
  if (m.reference) await pixels(encoded(m.file), m.width, m.height);
  const refRgba = await pixels(encoded(m.reference ?? m.file), m.width, m.height);
  if (m.reference) for (let i = 0; i < refRgba.length; i += 4) { const a = refRgba[i + 3] / 255; for (let k = 0; k < 3; k++) refRgba[i + k] = Math.round(refRgba[i + k] * a + 255 * (1 - a)); refRgba[i + 3] = 255; }
  const ref = prepare(refRgba, m.width, m.height);
  const total = new Float32Array(m.width * m.height);
  for (const engine of engines) {
    if (!runsOn(engine, m)) continue;
    const tiled = showsTiles(engine, opts['tile-imported']);
    const key = engine.id + '/' + m.id, trace = traces[key] ?? {};
    const size = !trace.error && existsSync(svgPath(engine, m)) ? statSync(svgPath(engine, m)).size : null;
    const svg = size !== null && size <= MAX_SVG_BYTES ? readFileSync(svgPath(engine, m), 'utf8') : null;
    // An SVG that is missing, does not parse, does not draw or embeds a bitmap is scored as an
    // empty image: dropping the row instead would reward an engine for failing on hard inputs.
    let status = 'ok', rendered = null, drawn = false;
    if (size === null) status = trace.timedOut ? 'timed out' : trace.error ? 'failed' : 'missing';
    else if (svg === null) status = 'SVG over ' + MAX_SVG_BYTES / 1e6 + ' MB';
    else if (/<(?:\w+:)?image\b/i.test(svg)) status = 'embeds a bitmap';
    else if (unrenderable.has(key)) status = unrenderable.get(key);
    else { drawn = true; serving = scalable(svg); if (!(rendered = await pixels({ url: '/svg?' + key, keep: tiled }, m.width, m.height, key))) status = 'invalid SVG'; }
    if (tiled) {
      if (!drawn) await pixels({}, m.width, m.height); // an empty tile keeps the sheet's columns aligned
      columns[m.id].push(engine.id);
    }
    const result = compare(ref, prepare(rendered ?? new Uint8Array(m.width * m.height * 4), m.width, m.height));
    if (engine.set === 'color') for (let i = 0; i < total.length; i++) total[i] += result.error[i];
    delete result.error;
    scored.push({ image: m.id, category: m.category, engine: engine.id, status, ...result, anchors: svg ? countAnchors(svg) : 0, bytes: svg ? Buffer.byteLength(svg) : size ?? 0, seconds: trace.seconds ?? null });
  }
  // The crop the viewer zooms into: the square where the color engines differ most from the
  // source. A fifth of the long side, and no more than a tile, so a large image is shown at
  // its own pixel size there instead of shrunk.
  const crop = worstSquare(total, m.width, m.height, Math.min(m.width, m.height, TILE, Math.max(12, Math.round(Math.max(m.width, m.height) / 5))));
  writeFileSync(join(outDir, 'tiles', m.id + '.webp'), Buffer.from(await page.evaluate(sheet, { width: m.width, height: m.height, crop, tile: TILE, rasters: m.reference ? 2 : 1 }), 'base64'));
  return scored;
}
for (const m of manifest) {
  for (;;) {
    await openPage();
    try { rows.push(...await score(m)); break; } catch (error) {
      if (!(error instanceof RenderFailure)) throw error;
      // Start over on this image, with that SVG left undrawn
      unrenderable.set(error.key, error.message);
      console.log('  ' + error.key + ': ' + error.message);
    }
  }
  console.log('scored ' + m.id);
}
const chromiumVersion = browser.version();
await chromiumServer.kill();
server.close();
server.closeAllConnections();

// ---- report --------------------------------------------------------------------------------
const git = (args) => { try { return execFileSync('git', args, { cwd: here, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
const run = {
  date: new Date().toISOString(), commit: process.env.BENCH_COMMIT || git(['rev-parse', 'HEAD']), set: setName, images: manifest.length, setImages: fullManifest.length, setDigest, only: opts.only ?? null, baseline: opts.baseline, timeoutSeconds: TIMEOUT,
  node: process.version, playwright: require('playwright/package.json').version, chromium: chromiumVersion, platform: platform() + ' ' + release() + ' ' + arch(), cpu: cpus().length + ' x ' + cpus()[0].model.trim(), memoryGB: Math.round(totalmem() / 2 ** 30),
  engines: engines.map(({ id, name, set, settings, version, build, imported, terms }) => ({ id, name, set, settings, version, build, imported: Boolean(imported), terms })), skipped,
};
writeReport({ outDir, manifest, rows, columns, tile: TILE, run });
console.log('\nwrote ' + outDir + '/{results.md,results.csv,viewer.html,run.json,tiles/}' + (skipped.length ? '\nskipped: ' + skipped.join('; ') : ''));
