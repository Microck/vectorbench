import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { buildHiddenBundle, encodePng, verifyHiddenBundle } from '../tools/sets.mjs';
import { checkRunBudget, formatPrComment, formatReservationComment, selectEngines, validateSubmission } from '../tools/pr-score.mjs';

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

test('downscaled hidden scoring flips the pixel-grid cheat in favor of smooth vectors and isolates metadata', async () => {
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

    // Two real fixture engines: a 1-rect-per-pixel staircase cheat vs a smooth vector using spaced XML attributes.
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
          // Include namespace-prefixed <svg:svg> root, spaced XML attributes, and a long url( whitespace
          // comment to verify scalable() produces valid XML and validateSvg() runs in linear time.
          return '<svg:svg xmlns:svg="http://www.w3.org/2000/svg" width = "' + width + '" height = "' + height + '" viewBox = "0 0 64 64">'
            + '<!-- url(' + ' '.repeat(25000) + 'ok) -->'
            + '<svg:rect width="64" height="64" fill="#ffffff"/>'
            + '<svg:polygon points="32.2,6.2 58.2,32.1 32.1,58.2 6.2,32.1" fill="#e03e2d"/>'
            + '<svg:circle cx="32.15" cy="32.15" r="10.9" fill="#ffffff"/>'
            + '<svg:path d="M20.1,44.1 L44.1,20.1" stroke="#1a1a2e" stroke-width="4" stroke-linecap="round"/>'
            + '</svg:svg>';
        },
      };
    `);

    // Pre-mount probe: capture clean engines.json before hidden inputs exist.
    const probeOut = join(work, 'probe');
    execFileSync(process.execPath, [benchBin, '--probe-only', '--engines-dir', enginesDir, '--out', probeOut], { stdio: 'pipe' });
    assert.ok(existsSync(join(probeOut, 'engines.json')));

    // Phase 1: --trace-only sees ONLY bundle/inputs (no references).
    const svgOut = join(work, 'svgs');
    execFileSync(process.execPath, [benchBin, '--trace-only', '--quiet', '--set', join(bundleDir, 'inputs'), '--engines-dir', enginesDir, '--out', svgOut], { stdio: 'pipe' });

    // Simulate a hostile sandbox overwriting post-mount engines.json with hidden input data.
    writeFileSync(join(svgOut, 'engines.json'), JSON.stringify([
      { id: 'smooth-vec', name: 'LEAKED_secret-mark', set: 'color', settings: 'LEAKED_BYTES', version: 'EXFIL' },
    ]));

    // Control check: 1x self-scoring reproduces the unfair pixel-grid win.
    const out1x = join(work, 'score-1x');
    execFileSync(process.execPath, [benchBin, '--score-only', '--set', join(bundleDir, 'inputs'), '--svg-dir', svgOut, '--engines-file', join(probeOut, 'engines.json'), '--out', out1x], { stdio: 'pipe' });
    const csv1x = readFileSync(join(out1x, 'results.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
    const by1x = Object.fromEntries(csv1x.map((r) => [r[3], { de00: Number(r[5]), ssim: Number(r[8]), f1: Number(r[11]), anchors: Number(r[15]) }]));
    assert.equal(by1x['pixel-grid'].de00, 0);
    assert.ok(by1x['pixel-grid'].de00 < by1x['smooth-vec'].de00);

    // Phase 2: 4x hidden high-res scoring flips the ranking cleanly and parses spaced XML attrs.
    const out4xFull = join(work, 'score-4x-full');
    execFileSync(process.execPath, [benchBin, '--score-only', '--set', join(bundleDir, 'inputs'), '--references', join(bundleDir, 'references'), '--svg-dir', svgOut, '--engines-file', join(probeOut, 'engines.json'), '--out', out4xFull], { stdio: 'pipe' });
    const csv4x = readFileSync(join(out4xFull, 'results.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
    const by4x = Object.fromEntries(csv4x.map((r) => [r[3], { status: r[4], de00: Number(r[5]), ssim: Number(r[8]), f1: Number(r[11]), anchors: Number(r[15]), refW: Number(r[22]), scale: Number(r[24]) }]));
    assert.equal(by4x['smooth-vec'].status, 'ok');
    assert.equal(by4x['smooth-vec'].refW, 256);
    assert.equal(by4x['smooth-vec'].scale, 4);
    assert.ok(by4x['smooth-vec'].de00 < by4x['pixel-grid'].de00, 'smooth vectors beat pixel-grid on delta E at 4x');
    assert.ok(by4x['smooth-vec'].ssim > by4x['pixel-grid'].ssim, 'smooth vectors beat pixel-grid on SSIM at 4x');
    assert.ok(by4x['smooth-vec'].f1 > by4x['pixel-grid'].f1, 'smooth vectors beat pixel-grid on Edge F1 at 4x');
    assert.equal(by4x['pixel-grid'].anchors, 64 * 64 * 4, 'rect pixel grid pays full anchor cost');
    assert.ok(by4x['smooth-vec'].anchors < 20);

    // Aggregate-only PR mode uses pre-mount engines.json, writes no CSV/viewer/tiles, and leaks nothing.
    const outAgg = join(work, 'score-4x-agg');
    const stdout = execFileSync(process.execPath, [benchBin, '--score-only', '--aggregate-only', '--set', join(bundleDir, 'inputs'), '--references', join(bundleDir, 'references'), '--svg-dir', svgOut, '--engines-file', join(probeOut, 'engines.json'), '--out', outAgg], { encoding: 'utf8' });
    assert.equal(existsSync(join(outAgg, 'results.csv')), false);
    assert.equal(existsSync(join(outAgg, 'viewer.html')), false);
    assert.equal(existsSync(join(outAgg, 'tiles')), false);
    const aggMd = readFileSync(join(outAgg, 'results.md'), 'utf8');
    const aggRun = readFileSync(join(outAgg, 'run.json'), 'utf8');
    assert.ok(!stdout.includes('secret-mark'));
    assert.ok(!aggMd.includes('secret-mark'));
    assert.ok(!aggMd.includes('LEAKED_'));
    assert.ok(!aggRun.includes('secret-mark'));
    assert.ok(aggMd.includes('References digest:'));
    const comment = formatPrComment({ headSha: 'abcdef1234567890', set: 'hidden-downscaled', runNumber: 1, reportMarkdown: aggMd });
    assert.ok(comment.includes('vectorbench-hidden-score sha=abcdef1234567890 set=hidden-downscaled run=1'));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('score-only rejects unsafe SVGs, symlinks, and FIFOs without hanging or leaking diagnostics', async () => {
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
    const enginesMeta = [
      ...cases.map(([id]) => ({ id, name: id, set: 'color', settings: 'test', version: '1' })),
      { id: 'bad-link', name: 'bad-link', set: 'color', settings: 'test', version: '1' },
      { id: 'bad-perm', name: 'bad-perm', set: 'color', settings: 'test', version: '1' },
    ];
    const probeFile = join(work, 'probe-engines.json');
    writeFileSync(probeFile, JSON.stringify(enginesMeta));
    for (const [id, svg] of cases) {
      mkdirSync(join(svgDir, 'svg', id), { recursive: true });
      writeFileSync(join(svgDir, 'svg', id, 'hidden-one.svg'), svg);
    }
    // Create a symlink SVG, an unreadable mode-000 SVG, and a real FIFO at traces.json.
    mkdirSync(join(svgDir, 'svg', 'bad-link'), { recursive: true });
    symlinkSync(join(bundleDir, 'references/images/hidden-one.png'), join(svgDir, 'svg', 'bad-link', 'hidden-one.svg'));
    mkdirSync(join(svgDir, 'svg', 'bad-perm'), { recursive: true });
    const unreadableSvg = join(svgDir, 'svg', 'bad-perm', 'hidden-one.svg');
    writeFileSync(unreadableSvg, '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>');
    chmodSync(unreadableSvg, 0o000);
    execFileSync('mkfifo', [join(svgDir, 'traces.json')]);

    const outDir = join(work, 'report');
    try {
      execFileSync(process.execPath, [benchBin, '--score-only', '--aggregate-only', '--set', join(bundleDir, 'inputs'), '--references', join(bundleDir, 'references'), '--svg-dir', svgDir, '--engines-file', probeFile, '--out', outDir], { stdio: 'pipe', timeout: 15_000 });
    } finally {
      chmodSync(unreadableSvg, 0o600);
    }
    const md = readFileSync(join(outDir, 'results.md'), 'utf8');
    assert.ok(!md.includes('hidden-one'));
    for (const [id, , reason] of cases) {
      assert.ok(md.includes('| ' + id + ' | ' + reason + ' | 1 |'), 'missing rejection row for ' + id);
    }
    assert.ok(md.includes('| bad-link | invalid artifact | 1 |'));
    if (process.getuid?.() !== 0) {
      assert.ok(md.includes('| bad-perm | invalid artifact | 1 |'));
    }

    // Hostile engines.json with secret string in id + invalid set must emit ONLY a fixed error code.
    const badMeta = join(work, 'bad-engines.json');
    writeFileSync(badMeta, JSON.stringify([{ id: 'secret-leak-token', name: 'x', set: 'invalid' }]));
    const failRes = spawnSync(process.execPath, [benchBin, '--score-only', '--aggregate-only', '--set', join(bundleDir, 'inputs'), '--references', join(bundleDir, 'references'), '--svg-dir', svgDir, '--engines-file', badMeta, '--out', join(work, 'fail-out')], { encoding: 'utf8', timeout: 10_000 });
    assert.notEqual(failRes.status, 0);
    assert.equal(failRes.stderr.trim(), 'aggregate scoring failed: invalid_engine_set');
    assert.ok(!failRes.stderr.includes('secret-leak-token'));

    // FIFO at engines.json must fail immediately without blocking.
    const fifoMeta = join(work, 'fifo-engines.json');
    execFileSync('mkfifo', [fifoMeta]);
    const fifoRes = spawnSync(process.execPath, [benchBin, '--score-only', '--aggregate-only', '--set', join(bundleDir, 'inputs'), '--references', join(bundleDir, 'references'), '--svg-dir', svgDir, '--engines-file', fifoMeta, '--out', join(work, 'fifo-out')], { encoding: 'utf8', timeout: 10_000 });
    assert.notEqual(fifoRes.status, 0);
    assert.equal(fifoRes.stderr.trim(), 'aggregate scoring failed: invalid_engine_metadata');
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('verifyHiddenBundle catches leaked fields, tampering, path traversal, and re-encoded public sources', () => {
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

    // Re-encoding a public JPEG source as a PNG reference must STILL fail --disjoint via sourceSha256.
    const pubCopyDir = join(work, 'pub-jpeg');
    mkdirSync(pubCopyDir, { recursive: true });
    writeFileSync(join(pubCopyDir, 'bananas.jpg'), readFileSync(join(repoRoot, 'sets/public/images/photo-bananas.jpg')));
    const pubBundle = join(work, 'pub-bundle');
    buildHiddenBundle(pubCopyDir, pubBundle, { scale: 4 });
    assert.throws(
      () => verifyHiddenBundle(pubBundle, { disjointDirs: [join(repoRoot, 'sets/public')] }),
      /overlaps public image/,
    );

    // Unlisted extra files inside inputs/ must fail verification, and rebuilding clears stale files.
    const staleFile = join(bundleDir, 'inputs/images/stale-highres.png');
    writeFileSync(staleFile, origRef);
    assert.throws(() => verifyHiddenBundle(bundleDir, { hashFile }), /unexpected unlisted file/);
    buildHiddenBundle(rawDir, bundleDir, { scale: 2, hashFile });
    assert.equal(existsSync(staleFile), false);
    verifyHiddenBundle(bundleDir, { hashFile });

    // Building with sources inside the destination bundle must fail without erasing existing references.
    assert.throws(
      () => buildHiddenBundle(join(bundleDir, 'references'), bundleDir, { scale: 2 }),
      /overlaps hidden bundle output/,
    );
    assert.equal(existsSync(refPath), true);
    verifyHiddenBundle(bundleDir, { hashFile });

    // Pointing --hash-file at a source image must fail without overwriting the source image.
    const rawSample = join(rawDir, 'sample.png');
    const origSourceBytes = readFileSync(rawSample);
    assert.throws(
      () => buildHiddenBundle(rawDir, bundleDir, { scale: 2, hashFile: rawSample }),
      /must not overwrite/,
    );
    assert.deepEqual(readFileSync(rawSample), origSourceBytes);

    // Tampering reference scoring metadata (e.g. flipping flatten) must fail the pinned hash commitment.
    const refsJsonPath = join(bundleDir, 'references/references.json');
    const origRefsJson = readFileSync(refsJsonPath, 'utf8');
    const mutatedRefs = JSON.parse(origRefsJson);
    mutatedRefs.sample.flatten = !mutatedRefs.sample.flatten;
    writeFileSync(refsJsonPath, JSON.stringify(mutatedRefs, null, 2) + '\n');
    assert.throws(() => verifyHiddenBundle(bundleDir, { hashFile }), /does not match/);
    writeFileSync(refsJsonPath, origRefsJson);
    verifyHiddenBundle(bundleDir, { hashFile });

    // Path traversal id in a source manifest must fail before writing outside outDir.
    const badSrc = join(work, 'bad-src');
    mkdirSync(join(badSrc, 'images'), { recursive: true });
    writeFileSync(join(badSrc, 'images/ok.png'), encodePng(new Uint8Array(8 * 8 * 4).fill(50), 8, 8));
    writeFileSync(join(badSrc, 'manifest.json'), JSON.stringify([{ id: '../../escape', file: 'images/ok.png', category: 'logo' }]));
    assert.throws(() => buildHiddenBundle(badSrc, join(work, 'escape-out'), { scale: 2 }), /invalid image id/);
    assert.equal(existsSync(join(work, 'escape.png')), false);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test('pr-score helpers validate submissions, skip removed files, authenticate bot budget comments, and guard output', () => {
  assert.deepEqual(validateSubmission({ engine: 'openvector', npm: 'openvector@0.2.0' }), { engine: 'openvector', npm: 'openvector@0.2.0' });
  assert.deepEqual(validateSubmission({ engine: 'custom_1', npm: '@org/tracer@1.2.3-rc.1' }), { engine: 'custom_1', npm: '@org/tracer@1.2.3-rc.1' });
  assert.throws(() => validateSubmission({ engine: 'openvector', npm: 'openvector@latest' }));
  assert.throws(() => validateSubmission({ engine: 'openvector', npm: 'openvector@0.2.0; rm -rf /' }));
  assert.throws(() => validateSubmission({ engine: 'openvector', env: { NODE_OPTIONS: '--require=x' } }));

  const work = mkdtempSync(join(tmpdir(), 'vb-pr-score-'));
  try {
    mkdirSync(join(work, 'submissions'), { recursive: true });
    mkdirSync(join(work, 'engines'), { recursive: true });
    writeFileSync(join(work, 'engines/vtracer.mjs'), 'export default {};');
    writeFileSync(join(work, 'submissions/openvector.json'), JSON.stringify({ engine: 'openvector', npm: 'openvector@0.2.0' }));
    // Deleted submission and deleted engine files must be skipped cleanly instead of throwing ENOENT.
    assert.deepEqual(
      selectEngines({
        changedFiles: ['engines/vtracer.mjs', 'engines/removed.mjs', 'submissions/openvector.json', 'submissions/deleted.json', 'README.md'],
        candidateDir: work,
      }),
      { engines: ['openvector', 'vtracer'], npmPackages: ['openvector@0.2.0'] },
    );
    assert.deepEqual(
      selectEngines({ changedFiles: ['submissions/openvector.json', 'submissions/deleted.json'], explicitEngines: 'rustorizer', candidateDir: work }),
      { engines: ['rustorizer'], npmPackages: ['openvector@0.2.0'] },
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }

  const bot = (sha, run, set = 'hidden-downscaled') => ({
    user: { login: 'github-actions[bot]' },
    body: '<!-- vectorbench-hidden-score sha=' + sha + ' set=' + set + ' run=' + run + ' -->\n### Hidden benchmark score',
  });
  // Untrusted user forging 3 markers or quoting a marker must NOT consume budget or block SHAs.
  const forged = {
    user: { login: 'random-user' },
    body: [
      '<!-- vectorbench-hidden-score sha=1111111 set=hidden-downscaled run=1 -->',
      '<!-- vectorbench-hidden-score sha=2222222 set=hidden-downscaled run=2 -->',
      '<!-- vectorbench-hidden-score sha=3333333 set=hidden-downscaled run=3 -->',
    ].join('\n'),
  };
  const quotedByBot = {
    user: { login: 'github-actions[bot]' },
    body: '> quoting a marker\n<!-- vectorbench-hidden-score sha=9999999 set=hidden-downscaled run=1 -->',
  };

  assert.deepEqual(checkRunBudget([forged, quotedByBot], '1111111', 'hidden-downscaled'), { allowed: true, runNumber: 1 });
  const c1 = bot('1111111', 1);
  const c2 = bot('2222222', 2);
  const c3 = bot('3333333', 3);
  assert.equal(checkRunBudget([forged, c1], '1111111', 'hidden-downscaled').allowed, false);
  assert.deepEqual(checkRunBudget([forged, c1, c2], '3333333', 'hidden-downscaled'), { allowed: true, runNumber: 3 });
  assert.equal(checkRunBudget([c1, c2, c3], '4444444', 'hidden-downscaled').allowed, false);
  assert.deepEqual(checkRunBudget([c1, c2, c3], '4444444', 'hidden-downscaled', { allowRescore: true }), { allowed: true, runNumber: 4 });
  assert.deepEqual(checkRunBudget([c1, c2, c3], '4444444', 'other-set'), { allowed: true, runNumber: 1 });

  // Failed reservation comments still carry the canonical leading marker and consume the run budget.
  const failedReserve = {
    user: { login: 'github-actions[bot]' },
    body: formatReservationComment({ headSha: '5555555', set: 'hidden-downscaled', runNumber: 1, failed: true }),
  };
  assert.equal(checkRunBudget([failedReserve], '5555555', 'hidden-downscaled').allowed, false);
  assert.deepEqual(checkRunBudget([failedReserve], '6666666', 'hidden-downscaled'), { allowed: true, runNumber: 2 });

  assert.throws(() => formatPrComment({ headSha: 'abcdef1', set: 'hidden-downscaled', runNumber: 1, reportMarkdown: '## Where openvector loses\n| a |' }));
  assert.throws(() => formatPrComment({ headSha: 'abcdef1', set: 'hidden-downscaled', runNumber: 1, reportMarkdown: 'See viewer.html' }));
});
