import { build } from 'esbuild'
import { copyFile, mkdir } from 'node:fs/promises'
const output = 'dist/viewer'
await mkdir(output, { recursive: true })
await Promise.all([
  build({
    entryPoints: ['src/viewer/viewer.ts', 'src/stage/stage.ts'],
    entryNames: '[name]',
    outdir: output,
    bundle: true,
    minify: true,
    target: 'es2022',
    legalComments: 'external',
  }),
  copyFile('src/viewer/index.html', output + '/index.html'),
])
