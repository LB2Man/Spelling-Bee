import { readFileSync as read, writeFileSync as write, readdirSync } from 'node:fs'
import path from 'node:path'
const utf = (p) => read(p, 'utf8')
const inline = (file, mime) => 'data:' + mime + ';base64,' + read(file).toString('base64')
const assets = readdirSync('dist/assets')
const pathOf = (ext, start = '') => 'dist/assets/' + assets.find((x) => x.startsWith(start) && x.endsWith(ext))
const bee = inline('dist/bee.svg', 'image/svg+xml')
const css = utf(pathOf('.css')).replace(
  /url\(\.\/([^)]+)\)/g,
  (_, n) => 'url("' + inline('dist/assets/' + n, n.endsWith('.ttf') ? 'font/ttf' : 'image/webp') + '")',
)
const credits = readdirSync('dist')
  .filter((n) => n.endsWith('.txt'))
  .map((n) => utf('dist/' + n))
  .join('\n\n')
// The PDF reader is a separate download and is left out of the standalone file, which asks for pasted text instead.
const js = utf('dist/' + utf('dist/index.html').match(/<script type="module"[^>]* src="\.\/([^"]+)"/)[1])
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
  .replace(/<script type="module" crossorigin[^>]*><\/script>/, '')
  .replace(/<link rel="stylesheet" crossorigin[^>]*>/, () => '<style>' + css + '</style>')
  .replaceAll('./bee.svg', bee)
  .replace(
    '</body>',
    () => '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '</script></body>',
  )
write(path.resolve(process.argv[2] || 'Spelling-Bee.html'), html)
