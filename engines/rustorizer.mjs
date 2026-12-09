import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';

const bin = process.env.RUSTORIZER_BIN
  || (process.env.PATH || '').split(delimiter).map((dir) => join(dir, 'rustorizer')).find((path) => existsSync(path));

export default {
  id: 'rustorizer',
  name: 'Rustorizer',
  set: 'color',
  settings: 'CLI defaults, no preset or per-image options',
  // The CLI has no --version flag; identify the source revision and binary independently.
  version: () => bin && existsSync(bin) ? process.env.RUSTORIZER_COMMIT || 'unversioned build' : null,
  build: () => createHash('sha256').update(readFileSync(bin)).digest('hex'),
  trace(image) {
    const out = join(image.scratch, 'rustorizer.svg');
    execFileSync(bin, [image.file, out], { stdio: ['ignore', 'ignore', 'pipe'] });
    return readFileSync(out, 'utf8');
  },
};
