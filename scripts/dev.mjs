import { build, preview } from 'vite'
import { execFileSync } from 'node:child_process'
import { watch } from 'node:fs'

// Keep development and production on the same asset and data pipeline.
// A browser reload after a build picks up the new files.
const data = () => execFileSync(process.execPath, ['scripts/build-data.mjs'], { stdio: 'inherit' })
data()
let timer
const sourceWatcher = watch('src/data', (_, file) => {
  if (!file || file === 'catalog.json' || !file.endsWith('.json')) return
  clearTimeout(timer)
  timer = setTimeout(() => {
    try {
      data()
    } catch {
      console.error('Fix the database error above to resume.')
    }
  }, 150)
})
const watcher = await build({
  configLoader: 'native',
  build: { watch: {}, outDir: '.dev', minify: false, reportCompressedSize: false },
})
let server
watcher.on('event', async (e) => {
  if (e.code === 'ERROR') console.error(e.error)
  if (e.code !== 'END' || server) return
  server = await preview({
    configLoader: 'native',
    build: { outDir: '.dev' },
    preview: { host: '127.0.0.1', port: 5178 },
  })
  server.printUrls()
})
async function close() {
  sourceWatcher.close()
  await watcher.close()
  await server?.close()
  process.exit(0)
}
process.on('SIGINT', close)
process.on('SIGTERM', close)
