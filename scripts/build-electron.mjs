import pkg from 'esbuild'
const { build } = pkg
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

async function buildElectron() {
  await build({
    entryPoints: [
      path.join(__dirname, '../electron/main.ts'),
      path.join(__dirname, '../electron/preload.ts')
    ],
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    outdir: path.join(__dirname, '../dist-electron'),
    external: ['electron', 'ws'],
    sourcemap: true,
    keepNames: false
  })
}

buildElectron().catch(err => {
  console.error(err)
  process.exit(1)
})
