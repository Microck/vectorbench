import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { buildHiddenBundle, encodePng, verifyHiddenBundle } from '../tools/sets.mjs';
import { checkRunBudget, formatPrComment, selectEngines, validateSubmission } from '../tools/pr-score.mjs';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const benchBin = join(repoRoot, 'bench.mjs');

/** Renders a clean SVG into a lossless PNG using the pinned Chromium. */
async function renderSvgToPng(svg, width, height) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const pixels = await page.evaluate(async ({ svg, width, height }) => {
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      await img.decode();
      const ctx = new OffscreenCanvas(width, height).getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);
      return Array.from(ctx.getImageData(0, 0, width, height).data);
    }, { svg, width, height });
    return encodePng(new Uint8Array(pixels), width, height);
  } finally {
    await browser.close();
  }
}

test('downscaled hidden scoring flips the pixel-grid cheat in favor of smooth vectors and keeps references private', async () => {
  const work = mkdtempSync(join(tmpdir(), 'vb-hidden-e2e-'));
  try {
    // Build a crisp 256x256 high-res source image with diagonals and curves.
    const truthSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="256" height="256">'
      + '<rect width="64" height="64" fill="#ffffff"/>'
      + '<polygon points="32,6 58,32 32,58 6,32" fill="#e03e2d"/>'
      + '<circle cx="32" cy="32" r="11" fill="#ffffff"/>'
      + '<path d="M20,44 L44,20" stroke="#1a1a2e" stroke-width="4" stroke-linecap="round"/>'
      + '</svg>';
    const rawDir = join(work, 'raw', 'logo');
    mkdirSync(rawDir, { recursive: true });
    writeFileSync(join(rawDir, 'secret-mark.png'), await renderSvgToPng(truthSvg, 256, 256));

    const bundleDir = join(work, 'bundle');
    const hashFile = join(work, 'hidden-downscaled.sha256');
    const built = buildHiddenBundle(join(work, 'raw'), bundleDir, { scale: 4, hashFile });
    assert.equal(built.count, 1);
    verifyHiddenBundle(bundleDir, { hashFile, disjointDirs: [join(repoRoot, 'sets/public')] });

    // Confirm inputs/manifest.json stays 64x64 and carries zero reference fields.
    const inputManifest = JSON.parse(readFileSync(join(bundleDir, 'inputs/manifest.json'), 'utf8'));
    assert.equal(inputManifest[0].width, 64);
    assert.equal(inputManifest[0].height, 64);
    assert.equal('reference' in inputManifest[0], false);

    // Two real fixture engines: a 1-rect-per-pixel staircase cheat vs a smooth 0.2-px-offset vector.
    const enginesDir = join(work, 'engines');
    mkdirSync(enginesDir, { recursive: true });
    writeFileSync(join(enginesDir, 'pixel-grid.mjs'), `
      export default {
        id: 'pixel-grid', name: 'PixelGrid', set: 'color', settings: '1 rect per pixel',
        version: () => '1.0',
        trace({ width, height, rgba }) {
          let body = '';
          for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
            const p = (y * width + x) * 4;
            body += '<rect x="' + x + '" y="' + y + '" width="1" height="1" fill="rgb(' + rgba[p] + ',' + rgba[p + 1] + ',' + rgba[p + 2] + ')"/>';
          }
          return '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">' + body + '</svg>';
        },
      };
    `);
    writeFileSync(join(enginesDir, 'smooth-vec.mjs'), `
      export default {
        id: 'smooth-vec', name: 'SmoothVec', set: 'color', settings: 'clean curves',
        version: () => '1.0',
        trace({ width, height }) {
          return '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 64 64">'
            + '<rect width="64" height="64" fill="#ffffff"/>'
            + '<polygon points="32.2,6.2 58.2,32.1 32.1,58.2 6.2,32.1" fill="#e03e2d"/>'
            + '<circle cx="32.15" cy="32.15" r="10.9" fill="#ffffff"/>'
            + '<path d="M20.1,44.1 L44.1,20.1" stroke="#1a1a2e" stroke-width="4" stroke-linecap="round"/>'
            + '</svg>';
        },
      };
    `);

    // Phase 1: --trace-only sees ONLY bundle/inputs (no references).
    const svgOut = join(work, 'svgs');
    execFileSync(process.execPath, [benchBin, '--trace-only', '--quiet', '--set', join(bundleDir, 'inputs'), '--engines-dir', enginesDir, '--out', svgOut], { stdio: 'pipe' });
    assert.ok(existsSync(join(svgOut, 'engines.json')));

    // Control check: 1x self-scoring reproduces the unfair pixel-grid win.
    const out1x = join(work, 'score-1x');
    execFileSync(process.execPath, [benchBin, '--score-only', '--set', join(bundleDir, 'inputs'), '--svg-dir', svgOut, '--out', out1x], { stdio: 'pipe' });
    const csv1x = readFileSync(join(out1x, 'results.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
    const by1x = Object.fromEntries(csv1x.map((r) => [r[3], { de00: Number(r[5]), ssim: Number(r[8]), f1: Number(r[11]), anchors: Number(r[15]) }]));
    assert.equal(by1x['pixel-grid'].de00, 0);
    assert.ok(by1x['pixel-grid'].de00 < by1x['smooth-vec'].de00);

    // Phase 2: 4x hidden high-res scoring with --aggregate-only flips the ranking cleanly.
    const out4xFull = join(work, 'score-4x-full');
    execFileSync(process.execPath, [benchBin, '--score-only', '--set', join(bundleDir, 'inputs'), '--references', join(bundleDir, 'references'), '--svg-dir', svgOut, '--out', out4xFull], { stdio: 'pipe' });
    const csv4x = readFileSync(join(out4xFull, 'results.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
    const by4x = Object.fromEntries(csv4x.map((r) => [r[3], { de00: Number(r[5]), ssim: Number(r[8]), f1: Number(r[11]), anchors: Number(r[15]), refW: Number(r[22]), scale: Number(r[24]) }]));
    assert.equal(by4x['smooth-vec'].refW, 256);
    assert.equal(by4x['smooth-vec'].scale, 4);
    assert.ok(by4x['smooth-vec'].de00 < by4x['pixel-grid'].de00, 'smooth vectors beat pixel-grid on delta E at 4x');
    assert.ok(by4x['smooth-vec'].ssim > by4x['pixel-grid'].ssim, 'smooth vectors beat pixel-grid on SSIM at 4x');
    assert.ok(by4x['smooth-vec'].f1 > by4x['pixel-grid'].f1, 'smooth vectors beat pixel-grid on Edge F1 at 4x');
    assert.equal(by4x['pixel-grid'].anchors, 64 * 64 * 4, 'rect pixel grid pays full anchor cost');
    assert.ok(by4x['smooth-vec'].anchors < 20);

    // Aggregate-only PR mode writes no CSV/viewer/tiles and never leaks the hidden image id.
    const outAgg = join(work, 'score-4x-agg');
    const stdout = execFileSync(process.execPath, [benchBin, '--score-only', '--aggregate-only', '--set', join(bundleDir, 'inputs'), '--references', join(bundleDir, 'references'), '--svg-dir', svgOut, '--out', outAgg], { encoding: 'utf8' });
    assert.equal(existsSync(join(outAgg, 'results.csv')), false);
    assert.equal(existsSync(join(outAgg, 'viewer.html')), false);
    assert.equal(existsSync(join(outAgg, 'tiles')), false);
    const aggMd = readFileSync(join(outAgg, 'results.md'), 'utf8');
    const aggRun = readFileSync(join(outAgg, 'run.json'), 'utf8');
    assert.ok(!stdout.includes('secret-mark'));
    assert.ok(!aggMd.includes('secret-mark'));
    assert.ok(!aggRun.includes('secret-mark'));
    assert.ok(aggMd.includes('References digest:'));
    // PR comment formatter accepts the aggregate-only report cleanly.
    const comment = formatPrComment({ headSha: 'abcdef1234567890', set: 'hidden-downscaled', runNumber: 1, reportMarkdown: aggMd });
    assert.ok(comment.includes('vectorbench-hidden-score sha=abcdef1234567890 set=hidden-downscaled run=1'));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('score-only rejects unsafe SVGs (bitmaps, scripts, foreignObject, external URLs) without leaking image ids', async () => {
  const work = mkdtempSync(join(tmpdir(), 'vb-unsafe-svg-'));
  try {
    const rawDir = join(work, 'raw');
    mkdirSync(rawDir, { recursive: true });
    writeFileSync(join(rawDir, 'hidden-one.png'), encodePng(new Uint8Array(16 * 16 * 4).fill(200), 16, 16));
    const bundleDir = join(work, 'bundle');
    buildHiddenBundle(rawDir, bundleDir, { scale: 2 });

    const svgDir = join(work, 'svgs');
    const cases = [
      ['bad-bitmap', '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><image href="data:image/png;base64,AA=="/></svg>', 'embeds a bitmap'],
      ['bad-script', '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><script>alert(1)</script></svg>', 'contains script'],
      ['bad-fo', '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><foreignObject width="8" height="8"/></svg>', 'embeds foreignObject'],
      ['bad-url', '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><use href="https://evil.example/a.svg"/></svg>', 'references external resource'],
      ['bad-import', '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><style>@import "https://evil.example/a.css";</style></svg>', 'references external resource'],
    ];
    mkdirSync(svgDir, { recursive: true });
    writeFileSync(join(svgDir, 'engines.json'), JSON.stringify(cases.map(([id]) => ({ id, name: id, set: 'color', settings: 'test', version: '1' }))));
    for (const [id, svg] of cases) {
      mkdirSync(join(svgDir, 'svg', id), { recursive: true });
      writeFileSync(join(svgDir, 'svg', id, 'hidden-one.svg'), svg);
    }

    const outDir = join(work, 'report');
    execFileSync(process.execPath, [benchBin, '--score-only', '--aggregate-only', '--set', join(bundleDir, 'inputs'), '--references', join(bundleDir, 'references'), '--svg-dir', svgDir, '--out', outDir], { stdio: 'pipe' });
    const md = readFileSync(join(outDir, 'results.md'), 'utf8');
    assert.ok(!md.includes('hidden-one'));
    for (const [id, , reason] of cases) {
      assert.ok(md.includes('| ' + id + ' | ' + reason + ' | 1 |'), 'missing rejection row for ' + id);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('verifyHiddenBundle catches leaked reference fields, hash tampering, and public overlap', () => {
  const work = mkdtempSync(join(tmpdir(), 'vb-verify-hidden-'));
  try {
    const rawDir = join(work, 'raw');
    mkdirSync(rawDir, { recursive: true });
    writeFileSync(join(rawDir, 'sample.png'), encodePng(new Uint8Array(16 * 16 * 4).fill(120), 16, 16));
    const bundleDir = join(work, 'bundle');
    const hashFile = join(work, 'hashes.sha256');
    buildHiddenBundle(rawDir, bundleDir, { scale: 2, hashFile });
    verifyHiddenBundle(bundleDir, { hashFile });

    // Tampering a reference file must fail verification.
    const refPath = join(bundleDir, 'references/images/sample.png');
    const origRef = readFileSync(refPath);
    writeFileSync(refPath, Buffer.concat([origRef, Buffer.from([0])]));
    assert.throws(() => verifyHiddenBundle(bundleDir, { hashFile }), /does not match/);
    writeFileSync(refPath, origRef);

    // Leaking a reference field into inputs/manifest.json must fail verification.
    const manPath = join(bundleDir, 'inputs/manifest.json');
    const origMan = readFileSync(manPath, 'utf8');
    const leaked = JSON.parse(origMan);
    leaked[0].reference = '../references/images/sample.png';
    writeFileSync(manPath, JSON.stringify(leaked));
    assert.throws(() => verifyHiddenBundle(bundleDir), /leaks reference field/);
    writeFileSync(manPath, origMan);

    // Overlap with a public set must fail verification.
    const fakePub = join(work, 'fake-pub');
    mkdirSync(fakePub, { recursive: true });
    writeFileSync(join(fakePub, 'manifest.json'), origMan);
    assert.throws(() => verifyHiddenBundle(bundleDir, { disjointDirs: [fakePub] }), /overlaps public image/);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('pr-score helpers validate submissions, select engines, enforce anti-probing budget, and guard comments', () => {
  assert.deepEqual(validateSubmission({ engine: 'openvector', npm: 'openvector@0.2.0' }), { engine: 'openvector', npm: 'openvector@0.2.0' });
  assert.deepEqual(validateSubmission({ engine: 'custom_1', npm: '@org/tracer@1.2.3-rc.1' }), { engine: 'custom_1', npm: '@org/tracer@1.2.3-rc.1' });
  assert.throws(() => validateSubmission({ engine: 'openvector', npm: 'openvector@latest' }));
  assert.throws(() => validateSubmission({ engine: 'openvector', npm: 'openvector@0.2.0; rm -rf /' }));
  assert.throws(() => validateSubmission({ engine: 'openvector', env: { NODE_OPTIONS: '--require=x' } }));

  const work = mkdtempSync(join(tmpdir(), 'vb-pr-score-'));
  try {
    mkdirSync(join(work, 'submissions'), { recursive: true });
    writeFileSync(join(work, 'submissions/openvector.json'), JSON.stringify({ engine: 'openvector', npm: 'openvector@0.2.0' }));
    assert.deepEqual(
      selectEngines({ changedFiles: ['engines/vtracer.mjs', 'submissions/openvector.json', 'README.md'], candidateDir: work }),
      { engines: ['openvector', 'vtracer'], npmPackages: ['openvector@0.2.0'] },
    );
    assert.deepEqual(
      selectEngines({ changedFiles: ['submissions/openvector.json'], explicitEngines: 'rustorizer', candidateDir: work }),
      { engines: ['rustorizer'], npmPackages: ['openvector@0.2.0'] },
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }

  const c1 = '<!-- vectorbench-hidden-score sha=1111111 set=hidden-downscaled run=1 -->';
  const c2 = '<!-- vectorbench-hidden-score sha=2222222 set=hidden-downscaled run=2 -->';
  const c3 = '<!-- vectorbench-hidden-score sha=3333333 set=hidden-downscaled run=3 -->';
  assert.deepEqual(checkRunBudget([], '1111111', 'hidden-downscaled'), { allowed: true, runNumber: 1 });
  assert.equal(checkRunBudget([c1], '1111111', 'hidden-downscaled').allowed, false);
  assert.deepEqual(checkRunBudget([c1, c2], '3333333', 'hidden-downscaled'), { allowed: true, runNumber: 3 });
  assert.equal(checkRunBudget([c1, c2, c3], '4444444', 'hidden-downscaled').allowed, false);
  assert.deepEqual(checkRunBudget([c1, c2, c3], '4444444', 'hidden-downscaled', { allowRescore: true }), { allowed: true, runNumber: 4 });
  assert.deepEqual(checkRunBudget([c1, c2, c3], '4444444', 'other-set'), { allowed: true, runNumber: 1 });

  assert.throws(() => formatPrComment({ headSha: 'abcdef1', set: 'hidden-downscaled', runNumber: 1, reportMarkdown: '## Where openvector loses\n| a |' }));
  assert.throws(() => formatPrComment({ headSha: 'abcdef1', set: 'hidden-downscaled', runNumber: 1, reportMarkdown: 'See viewer.html' }));
});
