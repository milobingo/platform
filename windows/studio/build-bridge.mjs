import {build} from 'esbuild';

await build({
  entryPoints: ['bridge-entry.mjs'],
  outfile: 'dist-bridge/platform.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  external: ['ws'],
});
