// Runs engine adapters in a child process, so the harness can stop a trace that passes the time
// limit. Half of the engines trace in-process and synchronously (VTracer's WebAssembly build,
// ImageTracer.js): nothing short of killing the process interrupts them. This file is both
// sides: createTracer() in the harness, and the worker it forks.
import { fork } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

const self = fileURLToPath(import.meta.url);

/**
 * The harness side. trace(job) runs one engine on one image and resolves, never rejects, to
 *   { seconds }                     the SVG is in job.out
 *   { seconds, error }              the engine threw, or the worker died (out of memory, a crash)
 *   { seconds, error, timedOut }    stopped at the limit; timedOut is that limit in seconds
 * job is { module, id, file, out, scratch }: the adapter file and the id of the engine in it,
 * the image file, where the SVG goes, and a temporary folder. One trace runs at a time.
 * The worker lives across traces and is started again after it is killed or dies.
 */
export function createTracer(timeoutSeconds) {
  let worker;
  const kill = () => {
    // The worker leads its own process group, so one signal also ends a potrace, autotrace or
    // openvector process it is waiting on.
    try { if (worker) process.kill(-worker.pid, 'SIGKILL'); } catch { /* it had already exited */ }
    worker = undefined;
  };
  process.once('exit', kill);
  const trace = (job) => new Promise((resolve) => {
    const child = (worker ??= fork(self, { detached: true }).once('exit', () => { if (worker === child) worker = undefined; }));
    let timer, started;
    const done = (result) => { clearTimeout(timer); child.off('message', onMessage); child.off('exit', onExit); resolve(result); };
    const onMessage = (message) => {
      if (!message.started) return done(message);
      // The clock starts when the engine does: decoding the image is the harness's work
      started = performance.now();
      timer = setTimeout(() => { kill(); done({ seconds: timeoutSeconds, error: 'timed out after ' + timeoutSeconds + ' s', timedOut: timeoutSeconds }); }, timeoutSeconds * 1000);
    };
    const onExit = (code, signal) => {
      done({ seconds: started ? +((performance.now() - started) / 1000).toFixed(3) : 0, error: 'the tracing process died (' + (signal ?? 'exit code ' + code) + ')' });
    };
    child.on('message', onMessage).on('exit', onExit);
    child.send(job);
  });
  return { trace, close: kill };
}

/** Decodes a PNG or JPEG file to 8-bit RGBA, the pixels every in-process engine is given. */
function decode(file) {
  const bytes = readFileSync(file);
  if (file.endsWith('.png')) { const png = PNG.sync.read(bytes); return { width: png.width, height: png.height, rgba: new Uint8Array(png.data.buffer, png.data.byteOffset, png.data.length) }; }
  const { width, height, data } = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 2048 });
  return { width, height, rgba: data };
}
/** The image flattened onto white as binary PPM, or PBM with pixels darker than half gray as ink. */
function pnm({ width, height, rgba }, bitmap) {
  const rowBytes = bitmap ? Math.ceil(width / 8) : width * 3, body = Buffer.alloc(rowBytes * height);
  for (let y = 0, p = 0; y < height; y++) for (let x = 0; x < width; x++, p++) {
    const a = rgba[p * 4 + 3] / 255, white = 255 * (1 - a);
    const r = Math.round(rgba[p * 4] * a + white), g = Math.round(rgba[p * 4 + 1] * a + white), b = Math.round(rgba[p * 4 + 2] * a + white);
    if (!bitmap) { body[p * 3] = r; body[p * 3 + 1] = g; body[p * 3 + 2] = b; }
    else if (0.2126 * r + 0.7152 * g + 0.0722 * b < 127.5) body[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7);
  }
  return Buffer.concat([Buffer.from((bitmap ? 'P4' : 'P6') + '\n' + width + ' ' + height + '\n' + (bitmap ? '' : '255\n')), body]);
}

// ---- the worker ----------------------------------------------------------------------------
if (process.send && process.argv[1] === self) {
  const engines = new Map(); // adapter file -> its engines
  let image; // the last image decoded: every engine traces it before the next one comes
  process.on('message', async (job) => {
    let seconds = 0;
    try {
      if (!engines.has(job.module)) engines.set(job.module, [(await import(pathToFileURL(job.module).href)).default].flat());
      const engine = engines.get(job.module).find((e) => e.id === job.id);
      if (image?.file !== job.file) image = { file: job.file, ...decode(job.file) };
      // Making the PNM an engine asks for is the harness's work too, so its time comes off the clock
      let converting = 0;
      const converted = (bitmap) => () => { const from = performance.now(), bytes = pnm(image, bitmap); converting += performance.now() - from; return bytes; };
      await new Promise((sent) => process.send({ started: true }, sent));
      const from = performance.now();
      let svg;
      try { svg = await engine.trace({ ...image, scratch: job.scratch, ppm: converted(false), pbm: converted(true) }); }
      finally { seconds = +((performance.now() - from - converting) / 1000).toFixed(3); }
      mkdirSync(dirname(job.out), { recursive: true });
      writeFileSync(job.out, svg);
      process.send({ seconds });
    } catch (error) { process.send({ seconds, error: String(error.message).split('\n')[0].slice(0, 200) }); }
  });
}
