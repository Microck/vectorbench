// Builds and maintains the benchmark image sets. Every image is fetched from an openly
// licensed source, processed in the pinned Chromium (so a rebuild gives the same pixels),
// and recorded in <set>/manifest.json with its source, author, license and SHA-256.
//
//   node tools/sets.mjs collect <sources.json> <set-dir>   add every source not yet in the set
//   node tools/sets.mjs split <staging> <public> <hidden> [fraction] [seed]
//                                                          move a stratified random share to a hidden set
//   node tools/sets.mjs build-hidden <source-dir> <bundle-dir> [--scale 4] [--jpeg-quality 75] [--categories ...] [--hash-file <path>]
//                                                          build a split hidden bundle (inputs/ + references/) of downscaled inputs
//   node tools/sets.mjs verify-hidden <bundle-dir> [hash-list] [--disjoint sets/public,sets/public-large]
//                                                          verify a split hidden bundle, its hash commitment, and disjointness
//   node tools/sets.mjs hashes <set-dir>                   print the sorted SHA-256 list of a set
//   node tools/sets.mjs verify <set-dir> [hash-list]       check every file against the manifest (and the list)
//
// A source entry is { id, category, from, render? }:
//   from    { pack, path }        a file of a package listed under "packs" in sources.json
//           { commons: "File:…" } a Wikimedia Commons file; author and license come from its API
//           { aic: 12345 }        an Art Institute of Chicago artwork; must be public domain (CC0)
//           Both take "width": the rendition to download, 1280 px for Commons and 843 px for
//           the Art Institute unless given. The large sets ask for up to 4096.
//           { derive: "id" }      another member of the set, recompressed or integer-downscaled; scored against that member
//   render  { long, scale, background, replace, format, quality }
//           SVG sources are drawn at "long" px on the long side; raster sources are only ever
//           scaled down to it. Derived entries accept { format: "jpeg", quality } for same-size
//           recompression or { scale: 2|4|8, format?, quality? } for exact integer box downscaling.
// A PNG drawn here is recompressed without loss when optipng is on the PATH, and no file may
// pass 4 MB, so a set stays small enough to commit.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve as resolvePath, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { chromium } from 'playwright';
import { cropToMultiple, downscaleRgba, random } from '../lib/metrics.mjs';

const UA = 'openvector-benchmark/1.0 (https://github.com/Microck/openvector; contact@micr.dev)';
// Share-alike, non-commercial and no-derivatives terms are left out on purpose: the sets hold
// resized and recompressed copies, and a permissive set is simpler to pass on.
const OPEN_LICENSE = /^(CC0|Public domain|PD\b|No restrictions|CC BY \d|MIT|ISC|Apache)/i;
const MAX_BYTES = 4 * 1024 * 1024;
const optipng = spawnSync('optipng', ['--version'], { encoding: 'utf8' }).stdout?.match(/OptiPNG version (\S+)/)?.[1];
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const writeJson = (file, value) => { writeFileSync(file + '.tmp', JSON.stringify(value, null, 2) + '\n'); renameSync(file + '.tmp', file); };
const text = (html) => String(html ?? '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

async function fetchBytes(url, cacheDir) {
  const cached = join(cacheDir, sha256(url).slice(0, 24));
  if (existsSync(cached)) return readFileSync(cached);
  for (let attempt = 1; ; attempt++) {
    // the Art Institute of Chicago asks API clients to identify themselves in this header
    const res = await fetch(url, { headers: { 'user-agent': UA, 'AIC-User-Agent': UA } });
    if (res.ok) { const bytes = Buffer.from(await res.arrayBuffer()); writeFileSync(cached, bytes); return bytes; }
    if (attempt === 4 || ![429, 500, 502, 503].includes(res.status)) throw new Error(url + ': HTTP ' + res.status);
    await new Promise((r) => setTimeout(r, 4000 * attempt));
  }
}
const fetchJson = async (url, cacheDir) => JSON.parse((await fetchBytes(url, cacheDir)).toString('utf8'));

/** Resolves where an entry comes from: { download, page, title, author, license }. */
async function resolve(from, packs, cacheDir) {
  if (from.pack) {
    const pack = packs[from.pack];
    if (!pack) throw new Error('unknown pack ' + from.pack);
    return { download: pack.base + encodeURI(from.path), page: pack.page, title: from.path, author: pack.author, license: pack.license, licenseUrl: pack.licenseUrl };
  }
  if (from.commons) {
    const width = from.width ?? 1280;
    const api = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata|mime|size&iiurlwidth=' + width + '&titles=' + encodeURIComponent(from.commons);
    const info = Object.values((await fetchJson(api, cacheDir)).query.pages)[0].imageinfo?.[0];
    if (!info) throw new Error('not on Commons: ' + from.commons);
    const meta = info.extmetadata;
    // Large photographs come down as the rendition of that width; SVG sources and small files as they are
    const download = info.mime !== 'image/svg+xml' && info.width > width ? info.thumburl : info.url;
    return { download, page: info.descriptionurl, title: from.commons.replace(/^File:/, ''), author: text(meta.Artist?.value) || 'not stated',
      license: text(meta.LicenseShortName?.value), licenseUrl: meta.LicenseUrl?.value };
  }
  if (from.aic) {
    const { data } = await fetchJson('https://api.artic.edu/api/v1/artworks/' + from.aic + '?fields=id,title,artist_display,date_display,is_public_domain,image_id,thumbnail', cacheDir);
    if (!data.is_public_domain) throw new Error('AIC ' + from.aic + ' is not public domain');
    // The image server does not enlarge: a width past the scan's own is cut back to it
    const width = Math.min(from.width ?? 843, data.thumbnail?.width ?? 843);
    return { download: 'https://www.artic.edu/iiif/2/' + data.image_id + '/full/' + width + ',/0/default.jpg', page: 'https://www.artic.edu/artworks/' + data.id,
      title: data.title + ' (' + data.date_display + ')', author: text(data.artist_display), license: 'CC0 1.0 (Art Institute of Chicago Open Access)',
      licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' };
  }
  throw new Error('entry has no usable "from"');
}

/** Runs in the page: draws one image and returns the encoded file as base64. */
async function draw({ base64, mime, long, background, format, quality }) {
  const img = new Image();
  img.src = 'data:' + mime + ';base64,' + base64;
  await img.decode();
  let w = img.naturalWidth, h = img.naturalHeight;
  let k = 1;
  if (long && (mime === 'image/svg+xml' || Math.max(w, h) > long)) k = long / Math.max(w, h);
  w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  if (background || format === 'jpeg') { ctx.fillStyle = background || '#ffffff'; ctx.fillRect(0, 0, w, h); }
  ctx.drawImage(img, 0, 0, w, h);
  const blob = await canvas.convertToBlob({ type: 'image/' + (format || 'png'), quality });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { base64: btoa(binary), width: w, height: h };
}

/** Gives an SVG explicit pixel dimensions, so Chromium reports its real aspect ratio. */
function sizedSvg(svg) {
  const root = svg.match(/<(?:[a-z_][\w.-]*:)?svg\b[^>]*>/i)[0];
  const box = root.match(/\bviewBox\s*=\s*(["'])(.+?)\1/i)?.[2].trim().split(/[\s,]+/).map(Number);
  const num = (name) => parseFloat(root.match(new RegExp('\\s' + name + '\\s*=\\s*["\']([\\d.]+)', 'i'))?.[1]);
  const w = box ? box[2] : num('width'), h = box ? box[3] : num('height');
  if (!(w > 0 && h > 0)) throw new Error('SVG without a viewBox or size');
  const bare = root.replace(/\s(?:width|height)\s*=\s*(["']).*?\1/gi, '');
  return svg.replace(root, bare.replace(/<(?:[a-z_][\w.-]*:)?svg\b/i, '$& width="' + w + '" height="' + h + '"' + (box ? '' : ' viewBox="0 0 ' + w + ' ' + h + '"')));
}

async function collect(sourcesFile, setDir) {
  const { packs = {}, images } = readJson(sourcesFile);
  const manifestFile = join(setDir, 'manifest.json');
  const manifest = existsSync(manifestFile) ? readJson(manifestFile) : [];
  const cacheDir = join(setDir, '.cache');
  for (const dir of ['images', '.cache']) mkdirSync(join(setDir, dir), { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const failed = [];
  for (const entry of images) {
    if (manifest.some((m) => m.id === entry.id)) continue;
    try {
      const render = entry.render;
      let record, bytes, mime, steps = [];
      let derivedDownscale = false;
      if (entry.from.derive) {
        const parent = manifest.find((m) => m.id === entry.from.derive);
        if (!parent) throw new Error('derives from ' + entry.from.derive + ', which is not in the set yet');
        bytes = readFileSync(join(setDir, parent.file));
        mime = parent.file.endsWith('.png') ? 'image/png' : 'image/jpeg';
        const isScale = Number.isInteger(render?.scale) && render.scale >= 2;
        if (!isScale && (render?.format !== 'jpeg' || render.long || render.background)) {
          throw new Error('a derived image is either a same-size JPEG copy ({ format: "jpeg", quality }) or an exact integer downscale ({ scale: 2|4|8, format?, quality? })');
        }
        if (isScale && (render.long || render.background)) {
          throw new Error('a downscaled derived image uses exact integer scale only (omit render.long and render.background)');
        }
        derivedDownscale = isScale;
        // The harness scores the trace of this copy against the clean parent, not against its own artifacts
        record = {
          title: parent.title, author: parent.author, license: parent.license, licenseUrl: parent.licenseUrl, source: parent.source, download: parent.download,
          derivedFrom: parent.id, reference: parent.file, refWidth: parent.width, refHeight: parent.height, refSha256: parent.sha256,
          scale: isScale ? render.scale : 1, refFlatten: render?.format === 'jpeg',
        };
        steps = [parent.processing, 'then'];
      } else {
        const src = await resolve(entry.from, packs, cacheDir);
        if (!OPEN_LICENSE.test(src.license)) throw new Error('license not on the allow-list: "' + src.license + '"');
        bytes = await fetchBytes(src.download, cacheDir);
        mime = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' }[extname(new URL(src.download).pathname).toLowerCase()];
        if (!mime) throw new Error('unsupported source type: ' + src.download);
        record = { title: src.title, author: src.author, license: src.license, licenseUrl: src.licenseUrl, source: src.page, download: src.download };
      }
      let file, width, height;
      if (mime === 'image/svg+xml') {
        if (!render?.long) throw new Error('an SVG source needs render.long');
        let svg = bytes.toString('utf8');
        for (const [a, b] of render.replace || []) svg = svg.replaceAll(a, b);
        if (/<image\b|<text\b|@font-face|<foreignObject\b/.test(svg)) throw new Error('SVG embeds a bitmap or needs fonts');
        bytes = Buffer.from(sizedSvg(svg));
        if (render.replace) steps.push('with ' + render.replace.map(([a, b]) => a + ' replaced by ' + b).join(', '));
        steps.push('SVG drawn at ' + render.long + ' px on the long side' + (render.background ? ' over ' + render.background : ' on a transparent background'));
      } else if (render) {
        if (render.long) steps.push('scaled down to at most ' + render.long + ' px on the long side');
        if (render.background && render.format !== 'jpeg') steps.push('flattened onto ' + render.background);
      }
      if (derivedDownscale) {
        const decoded = decodeImage(bytes, mime === 'image/png' ? '.png' : '.jpg');
        const down = downscaleRgba(decoded.rgba, decoded.width, decoded.height, render.scale);
        width = down.width; height = down.height;
        const asJpeg = render.format === 'jpeg';
        bytes = asJpeg ? encodeJpeg(down.rgba, width, height, Math.round((render.quality ?? 0.75) * 100)) : encodePng(down.rgba, width, height);
        file = 'images/' + entry.id + (asJpeg ? '.jpg' : '.png');
        steps.push('box-downscaled ' + render.scale + 'x to ' + width + 'x' + height + (asJpeg ? ' and saved as JPEG at quality ' + Math.round((render.quality ?? 0.75) * 100) + ' over white' : ' and saved as PNG'));
        if (!asJpeg && optipng) {
          const tmp = join(cacheDir, 'optipng-' + entry.id + '.png');
          writeFileSync(tmp, bytes);
          if (spawnSync('optipng', ['-quiet', '-o2', '-strip', 'all', tmp]).status !== 0) throw new Error('optipng failed');
          bytes = readFileSync(tmp);
          rmSync(tmp);
          steps.push('and recompressed without loss by OptiPNG ' + optipng);
        }
      } else if (render) {
        const out = await page.evaluate(draw, { base64: bytes.toString('base64'), mime, ...render });
        bytes = Buffer.from(out.base64, 'base64'); width = out.width; height = out.height;
        file = 'images/' + entry.id + (render.format === 'jpeg' ? '.jpg' : '.png');
        steps.push(render.format === 'jpeg' ? 'saved as JPEG at quality ' + Math.round(render.quality * 100) + (render.background ? ' over ' + render.background : ' over white') : 'saved as PNG');
        steps.push('(Chromium ' + browser.version() + ')');
        if (render.format !== 'jpeg' && optipng) {
          // Same pixels in fewer bytes: Chromium writes every PNG as 8-bit RGBA with light compression
          const tmp = join(cacheDir, 'optipng-' + entry.id + '.png');
          writeFileSync(tmp, bytes);
          if (spawnSync('optipng', ['-quiet', '-o2', '-strip', 'all', tmp]).status !== 0) throw new Error('optipng failed');
          bytes = readFileSync(tmp);
          rmSync(tmp);
          steps.push('and recompressed without loss by OptiPNG ' + optipng);
        }
      } else {
        ({ width, height } = await page.evaluate(async ({ base64, mime }) => { const i = new Image(); i.src = 'data:' + mime + ';base64,' + base64; await i.decode(); return { width: i.naturalWidth, height: i.naturalHeight }; }, { base64: bytes.toString('base64'), mime }));
        file = 'images/' + entry.id + (mime === 'image/png' ? '.png' : '.jpg');
        steps.push('file kept byte for byte');
      }
      if (bytes.length > MAX_BYTES) throw new Error((bytes.length / 1048576).toFixed(1) + ' MB is over the 4 MB limit: lower render.long, or save as JPEG');
      writeFileSync(join(setDir, file), bytes);
      manifest.push({ id: entry.id, file, category: entry.category, ...record, processing: steps.join(' '), width, height, bytes: bytes.length, sha256: sha256(bytes) });
      writeJson(manifestFile, manifest);
      console.log('added ' + entry.id);
    } catch (error) { failed.push(entry.id + ': ' + error.message); console.log('FAILED ' + entry.id + ': ' + error.message); }
  }
  await browser.close();
  if (failed.length) { console.error('\n' + failed.length + ' failed:\n' + failed.join('\n')); process.exitCode = 1; }
}

/** Copies a seeded random share of every category to the hidden set and the rest to the public one. Recompressed copies follow their source image. */
function split(staging, publicDir, hiddenDir, fraction = 0.3, seed = 20261129) {
  const all = readJson(join(staging, 'manifest.json'));
  const next = random(Number(seed));
  const hidden = new Set();
  for (const category of [...new Set(all.map((m) => m.category))].sort()) {
    const own = all.filter((m) => m.category === category && !m.derivedFrom).map((m) => m.id).sort();
    for (let i = own.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [own[i], own[j]] = [own[j], own[i]]; }
    for (const id of own.slice(0, Math.round(own.length * Number(fraction)))) hidden.add(id);
  }
  for (const m of all) if (m.derivedFrom && hidden.has(m.derivedFrom)) hidden.add(m.id);
  for (const [dir, keep] of [[publicDir, (m) => !hidden.has(m.id)], [hiddenDir, (m) => hidden.has(m.id)]]) {
    const part = all.filter(keep);
    for (const m of part) {
      mkdirSync(dirname(join(dir, m.file)), { recursive: true });
      writeFileSync(join(dir, m.file), readFileSync(join(staging, m.file)));
    }
    writeJson(join(dir, 'manifest.json'), part);
    console.log(dir + ': ' + part.length + ' images');
  }
}

/** Decodes a PNG or JPEG byte buffer into 8-bit RGBA pixels. */
export function decodeImage(bytes, filename) {
  if (/\.png$/i.test(filename)) {
    const png = PNG.sync.read(bytes);
    return { width: png.width, height: png.height, rgba: new Uint8Array(png.data.buffer, png.data.byteOffset, png.data.length) };
  }
  const { width, height, data } = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 2048 });
  return { width, height, rgba: data };
}

/** Encodes 8-bit RGBA pixels as a lossless PNG buffer. */
export function encodePng(rgba, width, height) {
  const png = new PNG({ width, height });
  png.data = Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength);
  return PNG.sync.write(png);
}

/** Flattens 8-bit RGBA pixels onto white and encodes as a JPEG buffer (quality 1 to 100). */
export function encodeJpeg(rgba, width, height, quality = 75) {
  const flat = Buffer.allocUnsafe(width * height * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3] / 255;
    flat[i] = Math.round(rgba[i] * a + 255 * (1 - a));
    flat[i + 1] = Math.round(rgba[i + 1] * a + 255 * (1 - a));
    flat[i + 2] = Math.round(rgba[i + 2] * a + 255 * (1 - a));
    flat[i + 3] = 255;
  }
  return Buffer.from(jpeg.encode({ data: flat, width, height }, quality).data);
}

const LEAKED_REF_KEYS = ['reference', 'refWidth', 'refHeight', 'refSha256', 'refFlatten', 'derivedFrom', 'sourceSha256'];
const SAFE_IMAGE_ID = /^[a-z0-9][a-z0-9_-]{0,120}$/i;

function safeChild(root, rel) {
  const base = resolvePath(root);
  const full = resolvePath(base, rel);
  if (full !== base && !full.startsWith(base + sep)) throw new Error('path escapes ' + base + ': ' + rel);
  return full;
}

/** Discovers high-res source images from either a set manifest.json or a raw folder of PNG/JPG files. */
function loadSourceImages(sourceDir, categoriesFilter) {
  const manifestFile = join(sourceDir, 'manifest.json');
  if (existsSync(manifestFile)) {
    return readJson(manifestFile)
      .filter((m) => !m.derivedFrom && (!categoriesFilter || categoriesFilter.has(m.category)))
      .map((m) => ({
        id: m.id,
        file: safeChild(sourceDir, m.file),
        category: m.category || 'downscaled',
        sourceKind: m.sourceKind ?? (m.download && /\.svg$/i.test(new URL(m.download).pathname) ? 'svg' : 'raster'),
      }));
  }
  const entries = [];
  const walk = (dir, cat) => {
    for (const name of readdirSync(dir).sort()) {
      if (name.startsWith('.')) continue;
      const full = join(dir, name);
      const st = statSync(full);
      if (st.isDirectory()) { walk(full, name); continue; }
      if (!/\.(png|jpe?g)$/i.test(name)) continue;
      const category = cat || 'downscaled';
      if (categoriesFilter && !categoriesFilter.has(category)) continue;
      const stem = basename(name, extname(name)).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
      if (!stem) throw new Error('cannot derive image id from filename: ' + name);
      const id = cat && !stem.startsWith(cat + '-') ? cat + '-' + stem : stem;
      entries.push({ id, file: full, category, sourceKind: 'raster' });
    }
  };
  walk(sourceDir, null);
  return entries;
}

/**
 * Builds a split hidden downscaled benchmark bundle:
 *   <outDir>/inputs/       only the downscaled inputs and a stripped manifest.json (safe to mount into offline sandbox)
 *   <outDir>/references/   only the crisp high-res PNG references and references.json (stays strictly on trusted host)
 * Returns the sorted commitment hash lines covering every input and reference file.
 */
export function buildHiddenBundle(sourceDir, outDir, { scale = 4, jpegQuality = null, categories = null, hashFile = null } = {}) {
  if (!Number.isInteger(scale) || scale < 2) throw new Error('--scale must be an integer >= 2');
  if (jpegQuality !== null && (!(jpegQuality >= 1 && jpegQuality <= 100))) throw new Error('--jpeg-quality must be between 1 and 100');
  const filter = categories?.length ? new Set(categories) : null;
  const sources = loadSourceImages(sourceDir, filter);
  if (!sources.length) throw new Error('no source images found in ' + sourceDir);

  const inputsDir = join(outDir, 'inputs');
  const refsDir = join(outDir, 'references');
  const expandPath = (p) => {
    const abs = resolvePath(p);
    try { return [abs, realpathSync(abs)]; } catch { return [abs]; }
  };
  const overlaps = (filePath, dirs) => expandPath(filePath).some((f) => dirs.some((d) => f === d || f.startsWith(d + sep)));
  const outputDirs = [...expandPath(inputsDir), ...expandPath(refsDir)];

  // Validate ids and reject sources inside inputs/ or references/ before touching disk.
  const seen = new Set();
  for (const src of sources) {
    if (!SAFE_IMAGE_ID.test(String(src.id ?? ''))) throw new Error('invalid image id: ' + src.id);
    if (seen.has(src.id)) throw new Error('duplicate image id: ' + src.id);
    seen.add(src.id);
    if (overlaps(src.file, outputDirs)) {
      throw new Error('source image overlaps hidden bundle output: ' + src.file);
    }
  }
  if (hashFile) {
    const hashPaths = expandPath(hashFile);
    const protectedSources = [sourceDir, join(sourceDir, 'manifest.json'), ...sources.map((s) => s.file)];
    if (
      overlaps(hashFile, outputDirs) ||
      protectedSources.some((p) => expandPath(p).some((sp) => hashPaths.includes(sp)))
    ) {
      throw new Error('hash file must not overwrite bundle outputs or source files: ' + hashFile);
    }
  }

  // Stage in a temporary sibling directory inside outDir so a failed build never erases prior bundles,
  // and swapping into inputs/ and references/ clears any stale files atomically on the same filesystem.
  mkdirSync(outDir, { recursive: true });
  const stageDir = mkdtempSync(join(outDir, '.build-'));
  const stageInputs = join(stageDir, 'inputs');
  const stageRefs = join(stageDir, 'references');
  const inputManifest = [];
  const references = Object.create(null);
  const commitments = [];
  try {
    mkdirSync(join(stageInputs, 'images'), { recursive: true });
    mkdirSync(join(stageRefs, 'images'), { recursive: true });

    for (const src of sources) {
      const sourceBytes = readFileSync(src.file);
      // Keep the raw source file hash in private reference metadata so --disjoint still catches
      // public sources even after re-encoding (e.g. a public JPEG saved as a PNG reference).
      const sourceSha256 = sha256(sourceBytes);
      const decoded = decodeImage(sourceBytes, src.file);
      // Exact integer multiple dimensions guarantee zero aspect distortion when scoring SVGs at high-res
      const refImg = cropToMultiple(decoded.rgba, decoded.width, decoded.height, scale);
      const lowImg = downscaleRgba(refImg.rgba, refImg.width, refImg.height, scale);

      const refRel = 'images/' + src.id + '.png';
      const refBytes = encodePng(refImg.rgba, refImg.width, refImg.height);
      const refHash = sha256(refBytes);
      writeFileSync(safeChild(stageRefs, refRel), refBytes);

      const asJpeg = jpegQuality !== null;
      const inputRel = 'images/' + src.id + (asJpeg ? '.jpg' : '.png');
      const inputBytes = asJpeg ? encodeJpeg(lowImg.rgba, lowImg.width, lowImg.height, jpegQuality) : encodePng(lowImg.rgba, lowImg.width, lowImg.height);
      const inputHash = sha256(inputBytes);
      writeFileSync(safeChild(stageInputs, inputRel), inputBytes);

      inputManifest.push({
        id: src.id,
        file: inputRel,
        category: src.category,
        sourceKind: src.sourceKind,
        width: lowImg.width,
        height: lowImg.height,
        bytes: inputBytes.length,
        sha256: inputHash,
      });
      references[src.id] = {
        file: refRel,
        width: refImg.width,
        height: refImg.height,
        bytes: refBytes.length,
        sha256: refHash,
        sourceSha256,
        flatten: asJpeg,
        scale,
      };
      commitments.push('input ' + inputHash, 'ref ' + refHash);
    }

    writeJson(join(stageInputs, 'manifest.json'), inputManifest);
    writeJson(join(stageRefs, 'references.json'), references);
    // Commit to manifest.json and references.json digests too so swapping entries or changing
    // scale/flatten fails verify-hidden without exposing hidden image IDs in the public hash file.
    commitments.push(
      'manifest ' + sha256(readFileSync(join(stageInputs, 'manifest.json'))),
      'references ' + sha256(readFileSync(join(stageRefs, 'references.json'))),
    );
    commitments.sort();

    // Move existing trees aside before installing replacements so any failure rolls back cleanly.
    const prevInputs = join(stageDir, 'prev-inputs');
    const prevRefs = join(stageDir, 'prev-refs');
    let movedInputs = false, movedRefs = false, installedInputs = false, installedRefs = false;
    try {
      if (existsSync(inputsDir)) { renameSync(inputsDir, prevInputs); movedInputs = true; }
      if (existsSync(refsDir)) { renameSync(refsDir, prevRefs); movedRefs = true; }
      renameSync(stageInputs, inputsDir); installedInputs = true;
      renameSync(stageRefs, refsDir); installedRefs = true;
    } catch (err) {
      if (installedRefs) try { renameSync(refsDir, stageRefs); } catch {}
      if (installedInputs) try { renameSync(inputsDir, stageInputs); } catch {}
      if (movedRefs) try { renameSync(prevRefs, refsDir); } catch {}
      if (movedInputs) try { renameSync(prevInputs, inputsDir); } catch {}
      throw err;
    }
  } finally {
    rmSync(stageDir, { recursive: true, force: true });
  }
  const commitmentText = commitments.join('\n') + '\n';
  if (hashFile) {
    mkdirSync(dirname(hashFile), { recursive: true });
    writeFileSync(hashFile, commitmentText);
  }
  const inputDigest = sha256(inputManifest.map((m) => m.sha256).sort().join('\n') + '\n');
  const refDigest = sha256(Object.values(references).map((r) => r.sha256).sort().join('\n') + '\n');
  return { count: inputManifest.length, inputDigest, refDigest, commitmentText };
}

/**
 * Verifies a split hidden bundle: confirms no reference fields leaked into inputs/manifest.json,
 * checks every input and reference SHA-256 and aspect alignment, checks the committed hash list
 * when provided, and confirms zero SHA-256 overlap with any public sets passed in disjointDirs.
 */
export function verifyHiddenBundle(bundleDir, { hashFile = null, disjointDirs = [] } = {}) {
  const inputsDir = join(bundleDir, 'inputs');
  const refsDir = join(bundleDir, 'references');
  const inputManifest = readJson(join(inputsDir, 'manifest.json'));
  const references = readJson(join(refsDir, 'references.json'));
  const commitments = [];
  const bundleHashes = new Set();

  for (const m of inputManifest) {
    for (const key of LEAKED_REF_KEYS) {
      if (key in m) throw new Error('inputs/manifest.json leaks reference field "' + key + '" on ' + m.id);
    }
    const actual = sha256(readFileSync(safeChild(inputsDir, m.file)));
    if (actual !== m.sha256) throw new Error('input ' + m.file + ' does not match its manifest hash');
    commitments.push('input ' + actual);
    bundleHashes.add(actual);

    const ref = Object.hasOwn(references, m.id) ? references[m.id] : null;
    if (!ref) throw new Error('missing reference for input ' + m.id);
    const refActual = sha256(readFileSync(safeChild(refsDir, ref.file)));
    if (refActual !== ref.sha256) throw new Error('reference ' + ref.file + ' does not match its hash');
    if (!(ref.width >= m.width && ref.height >= m.height && ref.width * m.height === ref.height * m.width)) {
      throw new Error('reference ' + ref.width + 'x' + ref.height + ' does not align with input ' + m.width + 'x' + m.height + ' for ' + m.id);
    }
    commitments.push('ref ' + refActual);
    bundleHashes.add(refActual);
    if (ref.sourceSha256) bundleHashes.add(ref.sourceSha256);
  }
  if (Object.keys(references).length !== inputManifest.length) {
    throw new Error('references.json count (' + Object.keys(references).length + ') does not match inputs (' + inputManifest.length + ')');
  }

  // Reject any unlisted files inside inputs/ or references/ so stale or extra files cannot leak into the container.
  const listFiles = (dir) => {
    const found = [];
    const walk = (cur) => {
      for (const name of readdirSync(cur).sort()) {
        const full = join(cur, name);
        const st = lstatSync(full);
        if (st.isSymbolicLink()) throw new Error('unexpected symlink in bundle: ' + basename(full));
        if (st.isDirectory()) walk(full);
        else found.push(resolvePath(full));
      }
    };
    walk(dir);
    return found;
  };
  const allowedInputs = new Set([resolvePath(join(inputsDir, 'manifest.json')), ...inputManifest.map((m) => safeChild(inputsDir, m.file))]);
  for (const f of listFiles(inputsDir)) {
    if (!allowedInputs.has(f)) throw new Error('unexpected unlisted file in inputs/: ' + basename(f));
  }
  const allowedRefs = new Set([resolvePath(join(refsDir, 'references.json')), ...Object.values(references).map((r) => safeChild(refsDir, r.file))]);
  for (const f of listFiles(refsDir)) {
    if (!allowedRefs.has(f)) throw new Error('unexpected unlisted file in references/: ' + basename(f));
  }

  commitments.push(
    'manifest ' + sha256(readFileSync(join(inputsDir, 'manifest.json'))),
    'references ' + sha256(readFileSync(join(refsDir, 'references.json'))),
  );
  commitments.sort();
  if (hashFile) {
    const expected = readFileSync(hashFile, 'utf8').trim();
    if (expected !== commitments.join('\n')) throw new Error('the hidden bundle does not match ' + hashFile);
  }

  for (const dir of disjointDirs) {
    const pub = readJson(join(dir, 'manifest.json'));
    for (const m of pub) {
      if (bundleHashes.has(m.sha256)) throw new Error('hidden bundle overlaps public image ' + m.id + ' in ' + dir);
    }
  }
  return { count: inputManifest.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  if (command === 'collect') await collect(...args);
  else if (command === 'split') split(...args);
  else if (command === 'build-hidden') {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: {
        scale: { type: 'string', default: '4' },
        'jpeg-quality': { type: 'string' },
        categories: { type: 'string' },
        'hash-file': { type: 'string' },
      },
    });
    if (positionals.length < 2) throw new Error('usage: node tools/sets.mjs build-hidden <source-dir> <bundle-dir> [--scale 4] [--jpeg-quality 75] [--categories ...] [--hash-file <path>]');
    const info = buildHiddenBundle(positionals[0], positionals[1], {
      scale: Number(values.scale),
      jpegQuality: values['jpeg-quality'] !== undefined ? Number(values['jpeg-quality']) : null,
      categories: values.categories ? values.categories.split(',').map((s) => s.trim()).filter(Boolean) : null,
      hashFile: values['hash-file'] ?? null,
    });
    console.log('built hidden bundle: ' + info.count + ' pairs (inputs ' + info.inputDigest.slice(0, 12) + ', refs ' + info.refDigest.slice(0, 12) + ')');
  } else if (command === 'verify-hidden') {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: { disjoint: { type: 'string' } },
    });
    if (!positionals.length) throw new Error('usage: node tools/sets.mjs verify-hidden <bundle-dir> [hash-list] [--disjoint dir1,dir2]');
    const info = verifyHiddenBundle(positionals[0], {
      hashFile: positionals[1] ?? null,
      disjointDirs: values.disjoint ? values.disjoint.split(',').map((s) => s.trim()).filter(Boolean) : [],
    });
    console.log(info.count + ' hidden input/reference pairs verified');
  } else if (command === 'hashes') console.log(readJson(join(args[0], 'manifest.json')).map((m) => m.sha256).sort().join('\n'));
  else if (command === 'verify') {
    const manifest = readJson(join(args[0], 'manifest.json'));
    for (const m of manifest) if (sha256(readFileSync(join(args[0], m.file))) !== m.sha256) throw new Error(m.file + ' does not match its manifest hash');
    if (args[1] && readFileSync(args[1], 'utf8').trim() !== manifest.map((m) => m.sha256).sort().join('\n')) throw new Error('the set is not the one in ' + args[1]);
    console.log(manifest.length + ' images match');
  }
  else { console.error('usage: node tools/sets.mjs collect|split|build-hidden|verify-hidden|hashes|verify … (see the top of this file)'); process.exitCode = 1; }
}
