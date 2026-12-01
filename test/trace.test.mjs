import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTracer } from '../lib/trace.mjs';

const module = fileURLToPath(new URL('fixtures/engines.mjs', import.meta.url));
const source = JSON.parse(readFileSync(new URL('../sets/public/manifest.json', import.meta.url), 'utf8'))[0];
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
/** Runs body with a tracer limited to one second per trace and a function that makes the job for a fixture engine. */
async function withTracer(body) {
  const scratch = mkdtempSync(join(tmpdir(), 'ov-trace-')), tracer = createTracer(1);
  try { await body(tracer, (id) => ({ module, id, file: fileURLToPath(new URL('../sets/public/' + source.file, import.meta.url)), out: join(scratch, id + '.svg'), scratch }), scratch); }
  finally { tracer.close(); rmSync(scratch, { recursive: true, force: true }); }
}

test('a trace past the time limit is killed and recorded as timed out, and the next trace still runs', () => withTracer(async (tracer, job) => {
  const from = performance.now();
  assert.deepEqual(await tracer.trace(job('spins')), { seconds: 1, error: 'timed out after 1 s', timedOut: 1 });
  assert.ok(performance.now() - from < 10_000, 'the harness did not wait for the engine');
  assert.ok(!existsSync(job('spins').out), 'no SVG is left to score');
  // The worker died with the engine in it, so this one runs in a new worker
  assert.deepEqual(Object.keys(await tracer.trace(job('quick'))), ['seconds']);
  assert.equal(readFileSync(job('quick').out, 'utf8'), '<svg xmlns="http://www.w3.org/2000/svg" width="' + source.width + '" height="' + source.height + '"/>');
}));

test('the time limit also ends the command a command-line adapter is waiting on', () => withTracer(async (tracer, job, scratch) => {
  assert.equal((await tracer.trace(job('waits'))).timedOut, 1);
  const pid = Number(readFileSync(join(scratch, 'pid'), 'utf8'));
  for (let i = 0; i < 50 && alive(pid); i++) await new Promise((r) => setTimeout(r, 100)); // the signal lands a moment later
  assert.ok(!alive(pid), 'the command is gone');
}));

test('an engine that throws, or takes the worker down, is a failure with its reason and not a timeout', () => withTracer(async (tracer, job) => {
  const thrown = await tracer.trace(job('throws'));
  assert.equal(thrown.error, 'no shapes found');
  assert.equal(thrown.timedOut, undefined);
  const died = await tracer.trace(job('exits'));
  assert.equal(died.error, 'the tracing process died (exit code 3)');
  assert.equal(died.timedOut, undefined);
  assert.deepEqual(Object.keys(await tracer.trace(job('quick'))), ['seconds']);
}));
