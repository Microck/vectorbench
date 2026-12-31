#!/usr/bin/env node
// Runs the benchmark: traces every image of a set with every engine, renders the SVGs in the
// pinned headless Chromium, scores them (lib/metrics.mjs) and writes the report (lib/report.mjs).
//
//   node bench.mjs                          the public set, into results/public/
//   node bench.mjs --set <dir> --out <dir>  another set, for example a hidden one
//   node bench.mjs --set <inputs> --references <refs> --out <dir>
//                                           score low-res inputs against separate high-res references
//   node bench.mjs --probe-only --engines-dir <dir> --out <probe>
//                                           capture engine metadata before hidden inputs are mounted
//   node bench.mjs --trace-only --set <inputs> --out <svgs>
//                                           run engines only (used inside the offline PR sandbox)
//   node bench.mjs --score-only --set <inputs> --references <refs> --svg-dir <svgs> --engines-file <probe>/engines.json --aggregate-only --out <dir>
//                                           score untrusted SVGs on the trusted host without importing PR code
//   node bench.mjs --only 'logo-|photo-'    only images whose id matches
//   node bench.mjs --engines vtracer,potrace
//   node bench.mjs --engines-dir <dir>      load engine adapters from another folder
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
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { arch, cpus, platform, release, tmpdir, totalmem } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { compare, countAnchors, prepare, worstSquare } from './lib/metrics.mjs';
import { showsTiles, writeReport } from './lib/report.mjs';
import { createTracer } from './lib/trace.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { values: opts } = parseArgs({
  options: {
    set: { type: 'string', default: join(here, 'sets/public') },
    'set-name': { type: 'string' },
    references: { type: 'string' },
    out: { type: 'string' },
    'svg-dir': { type: 'string' },
    'engines-dir': { type: 'string', default: join(here, 'engines') },
    'engines-file': { type: 'string' },
    only: { type: 'string' },
    engines: { type: 'string' },
    baseline: { type: 'string', default: 'openvector' },
    fresh: { type: 'boolean', default: false },
    timeout: { type: 'string', default: '300' },
    'tile-imported': { type: 'boolean', default: false },
    'probe-only': { type: 'boolean', default: false },
    'trace-only': { type: 'boolean', default: false },
    'score-only': { type: 'boolean', default: false },
    'aggregate-only': { type: 'boolean', default: false },
    quiet: { type: 'boolean', default: false },
  },
});

class BenchError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const probeOnly = opts['probe-only'];
const traceOnly = opts['trace-only'];
const scoreOnly = opts['score-only'];
const aggregateOnly = opts['aggregate-only'];
const quiet = opts.quiet || aggregateOnly;

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const ENGINE_ID = /^[a-z0-9][a-z0-9_-]{0,40}$/;
const MAX_METADATA_BYTES = 1_000_000;
const cleanText = (value, max = 120) => String(value ?? '').replace(/[\r\n|`<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** Resolves a relative file inside root and rejects path traversal outside root. */
function safePath(root, rel) {
  const base = resolve(root);
  const full = resolve(base, rel);
  if (full !== base && !full.startsWith(base + sep)) throw new BenchError('path_escape', 'path escapes ' + base + ': ' + rel);
  return full;
}

/**
 * Inspects an untrusted artifact using lstatSync (never following symlinks) and reads it only if
 * it is a regular file within maxBytes. Blocks FIFOs, sockets, devices, directories, and symlinks
 * from hanging or escaping the output directory during --score-only.
 */
function readRegularFile(filePath, maxBytes) {
  let st;
  try { st = lstatSync(filePath); } catch { return { kind: 'missing', size: null, content: null }; }
  if (!st.isFile()) return { kind: 'non_regular', size: null, content: null };
  if (st.size > maxBytes) return { kind: 'too_large', size: st.size, content: null };
  try { return { kind: 'ok', size: st.size, content: readFileSync(filePath, 'utf8') }; }
  catch { return { kind: 'unreadable', size: st.size, content: null }; }
}

function sanitizeEngineMeta(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new BenchError('invalid_engine_metadata', 'invalid engine metadata entry');
  if (!ENGINE_ID.test(String(raw.id ?? ''))) throw new BenchError('invalid_engine_id', 'invalid engine id');
  if (raw.set !== 'color' && raw.set !== 'bw') throw new BenchError('invalid_engine_set', 'invalid engine set');
  return {
    id: raw.id,
    name: cleanText(raw.name || raw.id, 80),
    set: raw.set,
    settings: cleanText(raw.settings || 'defaults', 160),
    version: cleanText(raw.version || 'unknown', 80),
    build: raw.build ? cleanText(raw.build, 80) : undefined,
  };
}

let chromiumServer, server;

async function main() {
  const modeCount = [probeOnly, traceOnly, scoreOnly].filter(Boolean).length;
  if (modeCount > 1) throw new BenchError('invalid_options', 'pass at most one of --probe-only, --trace-only, --score-only');
  if ((probeOnly || traceOnly) && opts.references) throw new BenchError('invalid_options', '--references is only used during scoring');

  const setDir = resolve(opts.set);
  const setName = opts['set-name'] || (basename(setDir) === 'inputs' ? basename(dirname(setDir)) : basename(setDir));
  const outDir = resolve(opts.out ?? join(here, 'results', setName));
  const svgDir = resolve(opts['svg-dir'] ?? outDir);
  const enginesDir = resolve(opts['engines-dir']);
  const referencesDir = opts.references ? resolve(opts.references) : null;

  // Seconds per trace. An engine still running then is killed and counts as failed on that image.
  const TIMEOUT = Number(opts.timeout);
  if (!(TIMEOUT > 0)) throw new BenchError('invalid_options', '--timeout takes a number of seconds');

  const filterEngines = opts.engines ? new Set(opts.engines.split(',').map((s) => s.trim()).filter(Boolean)) : null;
  if (filterEngines) {
    for (const id of filterEngines) if (!ENGINE_ID.test(id)) throw new BenchError('invalid_engine_id', 'invalid --engines id');
  }

  // ---- engines -----------------------------------------------------------------------------
  const engines = [], skipped = [];
  const seenEngineIds = new Set();

  if (scoreOnly) {
    // Never import untrusted engine adapters during --score-only: read sanitized metadata from a
    // regular file (preferring pre-mount --engines-file captured before hidden inputs exist).
    const enginesFile = opts['engines-file'] ? resolve(opts['engines-file']) : join(svgDir, 'engines.json');
    const metaFile = readRegularFile(enginesFile, MAX_METADATA_BYTES);
    if (metaFile.kind === 'non_regular' || metaFile.kind === 'too_large' || metaFile.kind === 'unreadable') {
      throw new BenchError('invalid_engine_metadata', 'engines.json must be a readable regular file under 1 MB');
    }
    if (metaFile.kind === 'ok') {
      let parsed;
      try { parsed = JSON.parse(metaFile.content); } catch { throw new BenchError('invalid_engine_metadata', 'engines.json is not valid JSON'); }
      if (!Array.isArray(parsed)) throw new BenchError('invalid_engine_metadata', 'engines.json must be a JSON array');
      for (const raw of parsed) {
        const engine = sanitizeEngineMeta(raw);
        if (seenEngineIds.has(engine.id)) throw new BenchError('duplicate_engine_id', 'duplicate engine id in engines.json');
        seenEngineIds.add(engine.id);
        if (filterEngines && !filterEngines.has(engine.id)) continue;
        engines.push(engine);
      }
    }
  } else {
    for (const file of readdirSync(enginesDir).filter((f) => f.endsWith('.mjs')).sort()) {
      const module = join(enginesDir, file);
      for (const engine of [(await import(pathToFileURL(module).href)).default].flat()) {
        if (!ENGINE_ID.test(String(engine?.id ?? ''))) throw new BenchError('invalid_engine_id', 'invalid engine id in ' + file);
        if (seenEngineIds.has(engine.id)) throw new BenchError('duplicate_engine_id', 'duplicate engine id');
        seenEngineIds.add(engine.id);
        if (filterEngines && !filterEngines.has(engine.id)) continue;
        const version = engine.version();
        if (version) engines.push({ ...engine, version, build: engine.build?.(), module });
        else skipped.push(engine.id + ': not installed');
      }
    }
  }

  if (!probeOnly && !traceOnly) {
    const importedRoot = join(here, 'imported');
    for (const id of existsSync(importedRoot) ? readdirSync(importedRoot).sort() : []) {
      if (!ENGINE_ID.test(id) || !existsSync(join(importedRoot, id, setName)) || (filterEngines && !filterEngines.has(id))) continue;
      // Only conflict with engines actually selected for scoring, not skipped uninstalled adapters.
      if (engines.some((e) => e.id === id)) throw new BenchError('duplicate_engine_id', 'duplicate imported engine id');
      const meta = readJson(join(importedRoot, id, 'engine.json'));
      engines.push({ id, set: 'color', version: 'imported', ...meta, imported: join(importedRoot, id, setName) });
    }
  }

  if (!engines.length) throw new BenchError('no_engines', 'no engines to run');

  if (probeOnly) {
    if (filterEngines) {
      for (const id of filterEngines) {
        if (!engines.some((e) => e.id === id)) throw new BenchError('engine_not_installed', 'requested engine not installed in sandbox: ' + id);
      }
    }
    mkdirSync(outDir, { recursive: true });
    writeFileSync(
      join(outDir, 'engines.json'),
      JSON.stringify(engines.map((e) => sanitizeEngineMeta(e)), null, 2) + '\n',
    );
    console.log('probed ' + engines.length + ' engine(s)');
    return;
  }

  // ---- the set -----------------------------------------------------------------------------
  const fullManifest = readJson(join(setDir, 'manifest.json'));
  for (const m of fullManifest) {
    const file = safePath(setDir, m.file);
    if (sha256(readFileSync(file)) !== m.sha256) throw new BenchError('manifest_hash_mismatch', m.file + ' does not match the hash in its manifest');
  }
  // One digest names the exact set a result was measured on. It is the SHA-256 of the sorted hash
  // list, so for a hidden set it matches the SHA-256 of its committed hash file.
  const setDigest = sha256(fullManifest.map((m) => m.sha256).sort().join('\n') + '\n');
  const manifest = opts.only ? fullManifest.filter((m) => new RegExp(opts.only).test(m.id)) : fullManifest;
  if (!manifest.length) throw new BenchError('no_images', 'no images to run');

  // ---- references (scoring only) -----------------------------------------------------------
  let referencesMap = null;
  let refDigest = null;
  if (!traceOnly && referencesDir) {
    const rawRefs = readJson(join(referencesDir, 'references.json'));
    referencesMap = Object.create(null);
    const entries = Array.isArray(rawRefs) ? rawRefs.map((r) => [r.id, r]) : Object.entries(rawRefs);
    const hashes = [];
    for (const [id, ref] of entries) {
      const file = safePath(referencesDir, ref.file);
      const actual = sha256(readFileSync(file));
      if (actual !== ref.sha256) throw new BenchError('reference_hash_mismatch', 'reference for ' + id + ' does not match its manifest hash');
      referencesMap[id] = ref;
      hashes.push(actual);
    }
    refDigest = sha256(hashes.sort().join('\n') + '\n');
  }

  /**
   * Resolves the clean reference image to score a trace against. Supports same-size degraded copies,
   * cross-resolution downscaled inputs with larger high-res references, and separate --references
   * directories kept outside the tracing sandbox.
   */
  function resolveReference(m) {
    let ref;
    if (referencesMap) {
      const entry = Object.hasOwn(referencesMap, m.id) ? referencesMap[m.id] : null;
      if (!entry) throw new BenchError('missing_reference', 'missing reference in --references for image ' + m.id);
      ref = {
        dir: referencesDir,
        file: entry.file,
        width: entry.width,
        height: entry.height,
        flatten: entry.flatten ?? /\.jpe?g$/i.test(m.file),
        external: true,
      };
    } else if (m.reference) {
      const file = safePath(setDir, m.reference);
      if (m.refSha256 && sha256(readFileSync(file)) !== m.refSha256) throw new BenchError('reference_hash_mismatch', 'reference ' + m.reference + ' does not match refSha256');
      ref = {
        dir: setDir,
        file: m.reference,
        width: m.refWidth ?? m.width,
        height: m.refHeight ?? m.height,
        flatten: m.refFlatten ?? /\.jpe?g$/i.test(m.file),
        external: true,
      };
    } else {
      ref = { dir: setDir, file: m.file, width: m.width, height: m.height, flatten: false, external: false };
    }
    if (!(ref.width >= m.width && ref.height >= m.height)) {
      throw new BenchError('invalid_reference_size', 'reference ' + ref.width + 'x' + ref.height + ' is smaller than input ' + m.width + 'x' + m.height + ' for ' + m.id);
    }
    // Exact cross-multiplication avoids floating-point drift and guarantees zero aspect stretching
    if (ref.width * m.height !== ref.height * m.width) {
      throw new BenchError('invalid_reference_aspect', 'reference aspect ratio ' + ref.width + 'x' + ref.height + ' does not match input ' + m.width + 'x' + m.height + ' for ' + m.id);
    }
    return ref;
  }

  // ---- trace -------------------------------------------------------------------------------
  const runsOn = (engine, m) => engine.set === 'color' || m.category === 'lineart';
  const svgPath = (engine, m) => (engine.imported
    ? safePath(engine.imported, m.id + '.svg')
    : safePath(join(svgDir, 'svg', engine.id), m.id + '.svg'));
  const tracesFile = join(scoreOnly ? svgDir : outDir, 'traces.json');
  mkdirSync(outDir, { recursive: true });

  let traces = Object.create(null);
  if (scoreOnly) {
    // Untrusted traces.json must be a regular file and valid JSON; malformed or non-regular files
    // are ignored cleanly so a hostile container cannot abort scoring or dodge the run budget.
    const tf = readRegularFile(tracesFile, MAX_METADATA_BYTES * 8);
    if (tf.kind === 'ok') {
      try {
        const rawTraces = JSON.parse(tf.content);
        if (rawTraces && typeof rawTraces === 'object' && !Array.isArray(rawTraces)) {
          for (const [key, entry] of Object.entries(rawTraces)) {
            const secs = typeof entry?.seconds === 'number' && Number.isFinite(entry.seconds) && entry.seconds >= 0
              ? Math.min(entry.seconds, TIMEOUT)
              : null;
            const timedOut = typeof entry?.timedOut === 'number' && Number.isFinite(entry.timedOut) && entry.timedOut > 0
              ? entry.timedOut
              : entry?.timedOut === true ? TIMEOUT : undefined;
            traces[key] = { seconds: secs, error: Boolean(entry?.error), ...(timedOut ? { timedOut } : {}) };
          }
        }
      } catch { /* ignore malformed untrusted traces.json; SVGs are still scored directly */ }
    }
  } else if (existsSync(tracesFile)) {
    traces = Object.assign(Object.create(null), readJson(tracesFile));
  }

  if (!scoreOnly) {
    // Every trace runs in a worker process (lib/trace.mjs) that is killed at the time limit.
    const scratch = mkdtempSync(join(tmpdir(), 'ov-bench-'));
    const tracer = createTracer(TIMEOUT);
    let done = 0;
    for (const m of manifest) {
      for (const engine of engines) {
        const key = engine.id + '/' + m.id;
        if (engine.imported || !runsOn(engine, m)) continue;
        // What a cached trace was made from. A trace of other input bytes or by another engine
        // build is traced again: reusing it would score the old SVG under the new version's name.
        // So is one that ran into another time limit, which says nothing about this one.
        const from = { input: m.sha256, version: engine.version, settings: engine.settings, build: engine.build };
        const cached = traces[key];
        const target = safePath(join(outDir, 'svg', engine.id), m.id + '.svg');
        if (!opts.fresh && cached && JSON.stringify(cached.from) === JSON.stringify(from) && (cached.timedOut ?? TIMEOUT) === TIMEOUT && (cached.error || existsSync(target))) continue;
        rmSync(target, { force: true }); // so a failed retrace is not scored with the SVG it replaces
        const result = await tracer.trace({ module: engine.module, id: engine.id, file: safePath(setDir, m.file), out: target, scratch });
        traces[key] = { from, ...result };
        if (result.error && !quiet) console.log('  ' + key + (result.timedOut ? ' ' : ' failed: ') + result.error);
        writeFileSync(tracesFile, JSON.stringify(traces, null, 1));
      }
      done++;
      if (!quiet) console.log('traced ' + m.id);
      else if (done % 10 === 0 || done === manifest.length) console.log('traced ' + done + '/' + manifest.length);
    }
    tracer.close();
    rmSync(scratch, { recursive: true, force: true });
    writeFileSync(join(outDir, 'engines.json'), JSON.stringify(engines.filter((e) => !e.imported).map((e) => sanitizeEngineMeta(e)), null, 2) + '\n');
    if (traceOnly) {
      console.log('traced ' + manifest.length + ' images with ' + engines.length + ' engine(s)');
      return;
    }
  }

  // ---- render in Chromium and score --------------------------------------------------------
  // Load Playwright lazily so --probe-only and --trace-only containers never need browser bindings.
  const { chromium } = await import('playwright');

  /**
   * Runs in the page. Draws an encoded image, or the SVG at a URL, on a width x height canvas and
   * posts its RGBA to the harness (when post is true). Returns false when there is nothing to draw
   * or the SVG does not load. The decoded picture is kept in the page (null when there is none)
   * for sheet() to draw the viewer tiles from, unless keep is false.
   */
  async function rasterize({ base64, mime, url, width, height, keep = true, post = true }) {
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
      if (source.width !== width || source.height !== height) throw new Error('decoded size ' + source.width + 'x' + source.height + ' is not the expected size ' + width + 'x' + height);
    } else return false; // no SVG to draw: an empty tile
    if (keep) kept[kept.length - 1] = source;
    if (!post) return true;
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
  if (!aggregateOnly) mkdirSync(join(outDir, 'tiles'), { recursive: true });

  // Chromium fetches each SVG from, and posts the pixels it drew to, a server in this process.
  // Neither fits through the DevTools protocol: a message of about 100 MB makes the browser drop
  // the connection, and a 4,096 px image is 67 MB of pixels before any encoding.
  let serving = '', received = () => {};
  server = createServer((req, res) => {
    if (req.method === 'POST') {
      const body = Buffer.allocUnsafe(Number(req.headers['content-length']));
      let at = 0;
      req.on('data', (chunk) => { chunk.copy(body, at); at += chunk.length; }).on('end', () => { res.end(); received(body); });
    } else if (req.url.startsWith('/svg')) {
      // Strict CSP blocks external images, scripts, fonts, and network fetches inside untrusted SVGs
      res.writeHead(200, {
        'content-type': 'image/svg+xml',
        'cache-control': 'no-store',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
      }).end(serving);
    } else res.end('<!doctype html><title>bench</title>');
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');

  /** Rejects SVGs that embed bitmaps, scripts, foreignObjects, or external URLs. */
  function validateSvg(svg) {
    if (/<(?:[a-z_][\w.-]*:)?image\b/i.test(svg)) return 'embeds a bitmap';
    if (/<(?:[a-z_][\w.-]*:)?foreignObject\b/i.test(svg)) return 'embeds foreignObject';
    if (/<(?:[a-z_][\w.-]*:)?script\b|\son[a-z]+\s*=/i.test(svg)) return 'contains script';
    // Non-overlapping whitespace groups avoid quadratic backtracking on long whitespace runs after url(.
    if (/@import\b|\b(?:xlink:)?href\s*=\s*["']\s*(?:https?:|file:|javascript:|data:|\/\/)|\burl\(\s*(?:["']\s*)?(?:https?:|file:|javascript:|data:|\/\/)/i.test(svg)) {
      return 'references external resource';
    }
    return null;
  }

  /**
   * Ensures the SVG has a viewBox and sets its root width/height to the reference pixel size so
   * Chromium rasterizes vectors natively at full reference resolution. Supports namespace-prefixed
   * <svg:svg> roots and optional XML whitespace around '='.
   */
  function scalable(svg, refWidth, refHeight, fallbackWidth, fallbackHeight) {
    const match = svg.match(/<(?:[a-z_][\w.-]*:)?svg\b[^>]*>/i);
    if (!match) return svg;
    let root = match[0];
    if (!/\bviewBox\s*=/i.test(root)) {
      const w = root.match(/\swidth\s*=\s*["']([\d.]+)(?:px|pt)?["']/i)?.[1] ?? String(fallbackWidth);
      const h = root.match(/\sheight\s*=\s*["']([\d.]+)(?:px|pt)?["']/i)?.[1] ?? String(fallbackHeight);
      root = root.replace(/<(?:[a-z_][\w.-]*:)?svg\b/i, '$& viewBox="0 0 ' + w + ' ' + h + '"');
    }
    root = root.replace(/\s(?:width|height)\s*=\s*(["'])[^"']*\1/gi, '');
    root = root.replace(/<(?:[a-z_][\w.-]*:)?svg\b/i, '$& width="' + refWidth + '" height="' + refHeight + '"');
    return svg.slice(0, match.index) + root + svg.slice(match.index + match[0].length);
  }

  let browser, page;
  /**
   * Starts Chromium, for every image and again after an SVG it could not draw. Chromium frees a
   * large SVG late, so a few images in a row can run a machine out of memory, and a page stuck
   * in an SVG takes no more work. The old browser is killed, not asked to close: it may not be
   * listening. All non-loopback requests are aborted at the network boundary.
   */
  async function openPage() {
    await chromiumServer?.kill();
    chromiumServer = await chromium.launchServer();
    browser = await chromium.connect(chromiumServer.wsEndpoint());
    page = await browser.newPage();
    const origin = 'http://127.0.0.1:' + server.address().port + '/';
    await page.route('**/*', (route) => (route.request().url().startsWith(origin) ? route.continue() : route.abort()));
    await page.goto(origin);
  }

  class RenderFailure extends Error {}
  /** Draws a job (see rasterize) and returns its RGBA, or null. An SVG that Chromium does not finish, or dies on, throws a RenderFailure naming "key". */
  async function pixels(job, width, height, key) {
    const shouldPost = job.post !== false;
    const posted = shouldPost ? new Promise((resolve) => { received = resolve; }) : null;
    const drawing = page.evaluate(rasterize, { ...job, width, height });
    if (!job.url) return (await drawing) ? (shouldPost ? posted : null) : null;
    let timer;
    try {
      return (await Promise.race([drawing, new Promise((_, reject) => { timer = setTimeout(() => reject(new RenderFailure('render timed out')), RENDER_TIMEOUT_MS); })])) ? await posted : null;
    } catch (error) {
      drawing.catch(() => {}); // still pending after a timeout: it rejects when the browser is killed
      if (!(error instanceof RenderFailure) && !quiet) console.log('  ' + key + ' does not render: ' + String(error.message).split('\n')[0].slice(0, 200));
      throw Object.assign(error instanceof RenderFailure ? error : new RenderFailure('does not render'), { key });
    } finally { clearTimeout(timer); }
  }

  const rows = [], columns = {};
  const unrenderable = new Map();
  const encoded = (dir, file) => ({ base64: readFileSync(safePath(dir, file)).toString('base64'), mime: /\.png$/i.test(file) ? 'image/png' : 'image/jpeg' });

  /** Scores every engine on one image, draws its sheet of tiles (unless aggregateOnly) and returns its rows. */
  async function score(m) {
    const scored = [];
    const refSpec = resolveReference(m);
    const { width: refW, height: refH } = refSpec;
    const scale = +(refW / m.width).toFixed(4);
    const wantTiles = !aggregateOnly;

    columns[m.id] = refSpec.external ? ['Input', 'Reference'] : ['Source'];
    if (refSpec.external && wantTiles) {
      await pixels({ ...encoded(setDir, m.file), keep: true, post: false }, m.width, m.height);
    }
    const refRgba = await pixels({ ...encoded(refSpec.dir, refSpec.file), keep: wantTiles, post: true }, refW, refH);
    if (refSpec.flatten) {
      for (let i = 0; i < refRgba.length; i += 4) {
        const a = refRgba[i + 3] / 255;
        for (let k = 0; k < 3; k++) refRgba[i + k] = Math.round(refRgba[i + k] * a + 255 * (1 - a));
        refRgba[i + 3] = 255;
      }
    }
    const ref = prepare(refRgba, refW, refH);
    const total = wantTiles ? new Float32Array(refW * refH) : null;

    for (const engine of engines) {
      if (!runsOn(engine, m)) continue;
      const tiled = wantTiles && showsTiles(engine, opts['tile-imported']);
      const key = engine.id + '/' + m.id, trace = traces[key] ?? {};
      const filePath = svgPath(engine, m);
      const artifact = trace.error ? { kind: 'missing', size: null, content: null } : readRegularFile(filePath, MAX_SVG_BYTES);
      const svg = artifact.kind === 'ok' ? artifact.content : null;
      // An SVG that is missing, non-regular (FIFO/symlink), does not parse, does not draw, or
      // violates the SVG safety rules is scored as an empty image.
      let status = 'ok', rendered = null, drawn = false;
      const rejected = svg !== null ? validateSvg(svg) : null;
      if (artifact.kind === 'missing') status = trace.timedOut ? 'timed out' : trace.error ? 'failed' : 'missing';
      else if (artifact.kind === 'non_regular' || artifact.kind === 'unreadable') status = 'invalid artifact';
      else if (artifact.kind === 'too_large') status = 'SVG over ' + MAX_SVG_BYTES / 1e6 + ' MB';
      else if (rejected) status = rejected;
      else if (unrenderable.has(key)) status = unrenderable.get(key);
      else {
        drawn = true;
        serving = scalable(svg, refW, refH, m.width, m.height);
        if (!(rendered = await pixels({ url: '/svg?' + encodeURIComponent(key), keep: tiled }, refW, refH, key))) status = 'invalid SVG';
      }
      if (tiled) {
        if (!drawn) await pixels({ keep: true, post: false }, refW, refH);
        columns[m.id].push(engine.id);
      }
      const result = compare(ref, prepare(rendered ?? new Uint8Array(refW * refH * 4), refW, refH));
      if (total && engine.set === 'color') for (let i = 0; i < total.length; i++) total[i] += result.error[i];
      delete result.error;
      scored.push({
        image: m.id, category: m.category, engine: engine.id, status, ...result,
        refWidth: refW, refHeight: refH, scale,
        anchors: svg ? countAnchors(svg) : 0, bytes: svg ? Buffer.byteLength(svg) : artifact.size ?? 0, seconds: trace.seconds ?? null,
      });
    }

    if (wantTiles) {
      // The crop the viewer zooms into: the square where the color engines differ most from the
      // reference. A fifth of the long side, and no more than a tile, so a large image is shown at
      // its own pixel size there instead of shrunk.
      const crop = worstSquare(total, refW, refH, Math.min(refW, refH, TILE, Math.max(12, Math.round(Math.max(refW, refH) / 5))));
      writeFileSync(join(outDir, 'tiles', m.id + '.webp'), Buffer.from(await page.evaluate(sheet, { width: refW, height: refH, crop, tile: TILE, rasters: refSpec.external ? 2 : 1 }), 'base64'));
    }
    return scored;
  }

  let scoredCount = 0;
  for (const m of manifest) {
    for (;;) {
      await openPage();
      try { rows.push(...await score(m)); break; } catch (error) {
        if (!(error instanceof RenderFailure)) throw error;
        // Start over on this image, with that SVG left undrawn
        unrenderable.set(error.key, error.message);
        if (!quiet) console.log('  ' + error.key + ': ' + error.message);
      }
    }
    scoredCount++;
    if (!quiet) console.log('scored ' + m.id);
    else if (scoredCount % 10 === 0 || scoredCount === manifest.length) console.log('scored ' + scoredCount + '/' + manifest.length);
  }
  const chromiumVersion = browser.version();
  await chromiumServer.kill();
  server.close();
  server.closeAllConnections();

  // ---- report ------------------------------------------------------------------------------
  const git = (args) => { try { return execFileSync('git', args, { cwd: here, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } };
  const run = {
    date: new Date().toISOString(),
    commit: process.env.BENCH_COMMIT || git(['rev-parse', 'HEAD']),
    set: setName,
    images: manifest.length,
    setImages: fullManifest.length,
    setDigest,
    ...(refDigest ? { refDigest } : {}),
    aggregateOnly,
    only: opts.only ?? null,
    baseline: opts.baseline,
    timeoutSeconds: TIMEOUT,
    node: process.version,
    playwright: require('playwright/package.json').version,
    chromium: chromiumVersion,
    platform: platform() + ' ' + release() + ' ' + arch(),
    cpu: cpus().length + ' x ' + cpus()[0].model.trim(),
    memoryGB: Math.round(totalmem() / 2 ** 30),
    engines: engines.map(({ id, name, set, settings, version, build, imported, terms }) => ({ id, name, set, settings, version, build, imported: Boolean(imported), terms })),
    skipped,
  };
  writeReport({ outDir, manifest, rows, columns, tile: TILE, run, aggregateOnly });
  const written = aggregateOnly ? '{results.md,run.json}' : '{results.md,results.csv,viewer.html,run.json,tiles/}';
  console.log('\nwrote ' + outDir + '/' + written + (skipped.length ? '\nskipped: ' + skipped.join('; ') : ''));
}

try {
  await main();
} catch (error) {
  await chromiumServer?.kill().catch(() => {});
  server?.close();
  server?.closeAllConnections?.();
  if (aggregateOnly) {
    // Privacy-preserving error boundary: never print untrusted strings, raw JSON slices, or hidden paths to public CI logs.
    console.error('aggregate scoring failed: ' + (error instanceof BenchError ? error.code : 'internal_error'));
    process.exit(1);
  }
  throw error;
}
