import { readFileSync as read, writeFileSync as write, readdirSync } from 'node:fs'
import path from 'node:path'
import { build } from 'vite'
const utf = (p) => read(p, 'utf8')
const inline = (file, mime) => 'data:' + mime + ';base64,' + read(file).toString('base64')
const assets = readdirSync('dist/assets')
const pathOf = (ext, start = '') => 'dist/assets/' + assets.find((x) => x.startsWith(start) && x.endsWith(ext))
const bee = inline('dist/bee.svg', 'image/svg+xml')
const credits = readdirSync('dist')
  .filter((n) => n.endsWith('.txt'))
  .map((n) => utf('dist/' + n))
  .join('\n\n')
// One file can't load parts later, so everything goes into one script. The PDF reader is left out: it is a
// large download, and the page asks for pasted text instead.
const { output } = await build({
  configFile: false, base: './', logLevel: 'error',
  build: { write: false, cssCodeSplit: false, assetsInlineLimit: 2048, rollupOptions: { external: [/^pdfjs-dist/], output: { inlineDynamicImports: true } } },
})
const css = output.find((f) => f.fileName.endsWith('.css')).source.replace(
  /url\(\.\/([^)]+)\)/g,
  (_, n) => 'url("' + inline('dist/assets/' + n, n.endsWith('.ttf') ? 'font/ttf' : 'image/webp') + '")',
)
const js = output.find((f) => f.isEntry).code
  .replace(/new URL\("(catalog|rules)-[^"]+\.json",import\.meta\.url\)\.href/g, (_, name) =>
    JSON.stringify(inline(pathOf('.json', name + '-'), 'application/json')),
  )
  .replaceAll('./bee.svg', bee)
  .replaceAll(
    '"./credits.txt"',
    'URL.createObjectURL(new Blob([' +
      JSON.stringify(credits) +
      '],{type:"text/plain;charset=utf-8"}))',
  )
if (/new URL\("(?:catalog|rules)-/.test(js) || !js.includes('data:application/json;base64,'))
  throw Error('Standalone catalog or rulebook is missing')
const html = utf('dist/index.html')
  .replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>\n?/g, '')
  .replace(/<link rel="modulepreload"[^>]*>\n?/g, '')
  .replace(/<script type="module" crossorigin[^>]*><\/script>/, '')
  .replace(/<link rel="stylesheet" crossorigin[^>]*>/, () => '<style>' + css + '</style>')
  .replaceAll('./bee.svg', bee)
  .replace(
    '</body>',
    () => '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '</script></body>',
  )
write(path.resolve(process.argv[2] || 'Spelling-Bee.html'), html)
