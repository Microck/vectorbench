import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { showsTiles, sizeBucket, writeReport } from '../lib/report.mjs';

const engine = (id, set) => ({ id, name: id, set, settings: 'defaults', version: '1', imported: false });
const row = (engine, de00, image = 'lineart-a') => ({ image, category: 'lineart', engine, status: 'ok', de00, de00White: de00, de00Black: de00, ssim: 0.9, ssimWhite: 0.9, ssimBlack: 0.9,
  edgeF1: 0.8, edgeF1White: 0.8, edgeF1Black: 0.8, leakPct: 0, anchors: 10, bytes: 2048, seconds: 0.1 });
/**
 * Writes a report for line-art images traced by the given engines and returns results.md and
 * results.csv. One 8 px image unless "images" lists others as [id, width, height, download];
 * "rows" replaces the default of one clean row per engine and image.
 */
function report(engines, set = 'public', { images = [['lineart-a', 8, 8]], rows, aggregateOnly = false, refDigest = undefined } = {}) {
  const outDir = mkdtempSync(join(tmpdir(), 'ov-report-'));
  try {
    writeReport({ outDir, tile: 180, aggregateOnly, columns: Object.fromEntries(images.map(([id]) => [id, ['Source', ...engines.map((e) => e.id)]])),
      rows: rows ?? images.flatMap(([id]) => engines.map((e, i) => row(e.id, i + 1, id))),
      manifest: images.map(([id, width, height, download = 'https://example.org/a.png']) => ({ id, category: 'lineart', width, height, title: 'A', author: 'B', license: 'CC0 1.0', source: 'https://example.org/a', ...(download === null ? {} : { download }) })),
      run: { date: '2026-01-01T00:00:00.000Z', commit: null, set, images: images.length, setImages: images.length, setDigest: 'x', ...(refDigest ? { refDigest } : {}), only: null, baseline: 'openvector', timeoutSeconds: 300, node: 'v24', playwright: '1', chromium: '1', platform: 'linux', cpu: '2 x test', memoryGB: 8, engines, skipped: [] } });
    return {
      md: readFileSync(join(outDir, 'results.md'), 'utf8'),
      csv: existsSync(join(outDir, 'results.csv')) ? readFileSync(join(outDir, 'results.csv'), 'utf8') : null,
      hasViewer: existsSync(join(outDir, 'viewer.html')),
      hasRunJson: existsSync(join(outDir, 'run.json')),
    };
  } finally { rmSync(outDir, { recursive: true, force: true }); }
}

test('a run with only a black-and-white engine reports the subset and no color rankings', () => {
  const { md } = report([engine('potrace', 'bw')]);
  assert.match(md, /## Black and white subset\n\n\| Engine [^\n]*\n[^\n]*\n\| potrace \| 1 \| 1\.0000 /);
  for (const heading of ['All images', 'Leaders by category', 'By category', 'Quality against anchor points']) assert.ok(!md.includes('## ' + heading), heading);
});

test('a run with color engines ranks them and names the leader', () => {
  const { md } = report([engine('openvector', 'color'), engine('vtracer', 'color'), engine('potrace', 'bw')]);
  assert.match(md, /## Leaders by category\n\n[^\n]*\n[^\n]*\n\| All images \| openvector \(1\.0000\) /);
  assert.match(md, /## Head to head against openvector\n\n[^\n]*\n[^\n]*\n\| vtracer \| \+1\.0000 /);
});

test('results.csv quotes text that holds a comma, so the columns stay in place', () => {
  const [header, line] = report([engine('potrace', 'bw')], 'set,copy "2"').csv.trim().split('\n');
  assert.ok(line.startsWith('"set,copy ""2""",lineart-a,lineart,potrace,ok,1,'), line);
  assert.equal(line.replace(/"(?:[^"]|"")*"/, 'x').split(',').length, header.split(',').length);
});

test('imported results from hosted tools are scored but left out of the viewer tiles by default', () => {
  const hosted = { ...engine('vectorizer_com', 'color'), imported: '/imported/vectorizer_com/public' };
  assert.equal(showsTiles(engine('openvector', 'color')), true);
  assert.equal(showsTiles(hosted), false);
  assert.equal(showsTiles(hosted, true), true, '--tile-imported opts back in');
  const { md, csv } = report([engine('openvector', 'color'), hosted]);
  assert.ok(csv.includes(',vectorizer_com,'), 'the hosted tool still has a scored row');
  assert.ok(md.includes('vectorizer_com (imported)'), 'and is still named in the tables');
});

/** One section of results.md: from its heading to the next heading of any level. */
const section = (md, heading) => md.split(/\n(?=#{2,4} )/).find((part) => part.startsWith(heading + '\n'));

test('sizeBucket sorts by the longest side, with 256 and 1,024 px as the edges', () => {
  assert.deepEqual([[256, 10], [10, 257], [1023, 1023], [1024, 1], [48, 4096]].map(([w, h]) => sizeBucket(w, h)), ['<=256', '257-1023', '257-1023', '>=1024', '>=1024']);
});

test('every size bucket gets the full table, and SVG renders are reported apart from raster originals', () => {
  const images = [['icon', 256, 100], ['scan', 300, 1023], ['poster', 1024, 512], ['logo', 4096, 2048, 'https://example.org/logo.svg?from=api'], ['logo-2', 2048, 2048, 'https://example.org/logo-2.svg']];
  const { md, csv } = report([engine('openvector', 'color'), engine('vtracer', 'color')], 'public', { images });
  const first = (n) => new RegExp('\\n\\n' + n + ' images?\\.\\n\\n\\| Engine \\| n \\| Failed \\| ΔE00 mean \\| 95% CI \\|[^\\n]*\\n[^\\n]*\\n\\| openvector \\| ' + n + ' \\| 0 \\| 1\\.0000 ');
  assert.match(section(md, '### Up to 256 px'), first(1));
  assert.match(section(md, '### 257 to 1,023 px'), first(1));
  assert.match(section(md, '### 1,024 px or more'), first(3));
  assert.ok(section(md, '### Up to 256 px').includes('All of them are raster originals.'));
  assert.match(section(md, '#### 1,024 px or more, drawn from SVG originals'), first(2));
  assert.match(section(md, '#### 1,024 px or more, raster originals'), first(1));
  assert.ok(csv.split('\n')[0].endsWith(',trace_seconds,width,height,size_bucket,source_kind,ref_width,ref_height,scale'));
  assert.ok(csv.includes('\npublic,logo,lineart,openvector,ok,') && /\npublic,logo,[^\n]*,4096,2048,>=1024,svg,4096,2048,1\n/.test(csv));
  assert.match(csv, /\npublic,scan,[^\n]*,300,1023,257-1023,raster,300,1023,1\n/);
});

test('trace time is given in seconds per size bucket, with p50, p90 and max next to the ratio', () => {
  const images = [...Array.from({ length: 10 }, (_, i) => ['small-' + i, 64, 64]), ['large', 2048, 1024]];
  const seconds = (engine, image) => (image === 'large' ? 8 : 0.01 * (Number(image.slice(6)) + 1)) * (engine === 'vtracer' ? 3 : 1);
  const engines = [engine('openvector', 'color'), engine('vtracer', 'color')];
  const { md } = report(engines, 'public', { images, rows: images.flatMap(([id]) => engines.map((e) => ({ ...row(e.id, 1, id), seconds: seconds(e.id, id) }))) });
  assert.deepEqual(section(md, '## Trace time').split('\n').slice(4, 10), [
    '| All images | openvector | 11 | 0 | 0.060 | 0.100 | 8.000 | 1.0× |', '| All images | vtracer | 11 | 0 | 0.180 | 0.300 | 24.000 | 3.0× |',
    '| Up to 256 px | openvector | 10 | 0 | 0.050 | 0.090 | 0.100 | 1.0× |', '| Up to 256 px | vtracer | 10 | 0 | 0.150 | 0.270 | 0.300 | 3.0× |',
    '| 1,024 px or more | openvector | 1 | 0 | 8.000 | 8.000 | 8.000 | 1.0× |', '| 1,024 px or more | vtracer | 1 | 0 | 24.000 | 24.000 | 24.000 | 3.0× |']);
});

test('a timed-out trace is a failure: scored, counted, listed, and timed at the limit', () => {
  const engines = [engine('openvector', 'color'), engine('vtracer', 'color'), engine('autotrace', 'color')];
  const empty = { anchors: 0, bytes: 0 };
  const { md, csv } = report(engines, 'public', { rows: [row('openvector', 1), { ...row('vtracer', 40), ...empty, status: 'timed out', seconds: 300 }, { ...row('autotrace', 50), ...empty, status: 'failed', seconds: 2 }] });
  assert.match(section(md, '## All images'), /\n\| openvector \| 1 \| 0 \| 1\.0000 [^\n]*\n\| vtracer \| 1 \| 1 \| 40\.0000 [^\n]*\n\| autotrace \| 1 \| 1 \| 50\.0000 /);
  assert.match(section(md, '## Failures'), /\n\| vtracer \| lineart-a \| timed out \|\n\| autotrace \| lineart-a \| failed \|/);
  // The crash stopped early for its own reasons, so it has no place among the times
  assert.deepEqual(section(md, '## Trace time').split('\n').slice(4, 7), ['| Up to 256 px | openvector | 1 | 0 | 0.100 | 0.100 | 0.100 | 1.0× |', '| Up to 256 px | vtracer | 1 | 1 | 300.000 | 300.000 | 300.000 | 3,000.0× |', '']);
  assert.ok(csv.includes(',vtracer,timed out,40,'));
});

test('aggregateOnly omits per-image tables, CSV, viewer, and hidden image ids', () => {
  const engines = [engine('openvector', 'color'), engine('vtracer', 'color')];
  const rows = [
    { ...row('openvector', 2, 'secret-logo-01'), refWidth: 256, refHeight: 256, scale: 4 },
    { ...row('vtracer', 1, 'secret-logo-01'), refWidth: 256, refHeight: 256, scale: 4 },
    { ...row('openvector', 40, 'secret-logo-02'), status: 'timed out', anchors: 0, bytes: 0, seconds: 300, refWidth: 256, refHeight: 256, scale: 4 },
    { ...row('vtracer', 1, 'secret-logo-02'), refWidth: 256, refHeight: 256, scale: 4 },
  ];
  const res = report(engines, 'hidden-downscaled', {
    images: [['secret-logo-01', 64, 64, null], ['secret-logo-02', 64, 64, null]],
    rows,
    aggregateOnly: true,
    refDigest: 'abc123',
  });
  assert.equal(res.csv, null);
  assert.equal(res.hasViewer, false);
  assert.equal(res.hasRunJson, true);
  assert.ok(res.md.includes('References digest: `abc123`'));
  assert.ok(res.md.includes('high-res reference'));
  assert.ok(!res.md.includes('secret-logo-01'));
  assert.ok(!res.md.includes('secret-logo-02'));
  assert.ok(!res.md.includes('## Where openvector loses'));
  assert.ok(!res.md.includes('viewer.html'));
  assert.ok(!res.md.includes('../../README.md'));
  assert.match(section(res.md, '## Failures'), /\| openvector \| timed out \| 1 \|/);
});
