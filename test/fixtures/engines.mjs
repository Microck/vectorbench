// Engines for test/trace.test.mjs: one that works, and the ways a trace can go wrong.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const engine = (id, trace) => ({ id, name: id, set: 'color', settings: 'test', version: () => '1', trace });
export default [
  engine('quick', (image) => '<svg xmlns="http://www.w3.org/2000/svg" width="' + image.width + '" height="' + image.height + '"/>'),
  // In-process and synchronous, like the WebAssembly and JavaScript engines: only a kill stops it
  engine('spins', () => { for (;;); }),
  // A command-line engine that hangs. The shell leaves the command's process id in the scratch folder.
  engine('waits', (image) => { spawnSync('sh', ['-c', 'echo $$ > "$1"; exec sleep 60', 'sh', join(image.scratch, 'pid')]); return '<svg/>'; }),
  engine('throws', () => { throw new Error('no shapes found'); }),
  engine('exits', () => process.exit(3)),
];
