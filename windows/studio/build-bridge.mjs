import {build} from 'esbuild';
import {cp} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

await build({
  entryPoints: ['bridge-entry.mjs'],
  outfile: 'dist-bridge/platform.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  external: ['ws'],
});

const vendor = 'vendor/duindorp-v22-20261215';
await cp(fileURLToPath(new URL(`../../scripts/vlampie-v5/${vendor}`, import.meta.url)),
  fileURLToPath(new URL(`./dist-bridge/${vendor}`, import.meta.url)), {recursive: true});
