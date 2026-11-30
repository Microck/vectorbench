// OpenVector's command-line tool at its defaults. Install it (`npm install -g openvector`) or
// build it from https://github.com/Microck/openvector, then put `openvector` on the PATH.
// OPENVECTOR_BIN points at another binary; OPENVECTOR_COMMIT labels the build in the results.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';

// The first `openvector` on the PATH, unless OPENVECTOR_BIN names one. The harness skips the
// engine when neither exists.
const bin = process.env.OPENVECTOR_BIN
  || (process.env.PATH || '').split(delimiter).map((dir) => join(dir, 'openvector')).find((path) => existsSync(path))
  || 'openvector';

export default {
  id: 'openvector',
  name: 'OpenVector',
  set: 'color',
  settings: '`openvector vectorize` with no options (automatic mode)',
  version: () => (existsSync(bin) ? execFileSync(bin, ['--version'], { encoding: 'utf8' }).trim() + (process.env.OPENVECTOR_COMMIT ? ' (' + process.env.OPENVECTOR_COMMIT + ')' : '') : null),
  // Development builds share a version number, so the binary's hash is what tells the harness
  // that cached traces came from another build.
  build: () => createHash('sha256').update(readFileSync(bin)).digest('hex'),
  trace(image) {
    const out = join(image.scratch, 'openvector.svg');
    execFileSync(bin, ['vectorize', image.file, '--output', out, '--force'], { timeout: image.timeout, stdio: ['ignore', 'ignore', 'pipe'] });
    return readFileSync(out, 'utf8');
  },
};
