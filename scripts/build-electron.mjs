import { build } from 'esbuild';
import path from 'node:path';
import fs from 'node:fs';

const outDir = path.resolve('dist-electron');
fs.mkdirSync(outDir, { recursive: true });

await Promise.all([
  build({
    entryPoints: ['electron/main.ts'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: path.join(outDir, 'main.cjs'),
    external: ['electron'],
    target: 'node20',
  }),
  build({
    entryPoints: ['electron/preload.ts'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: path.join(outDir, 'preload.cjs'),
    external: ['electron'],
    target: 'node20',
  }),
]);

console.log('Built Electron main & preload bundles into dist-electron/');
