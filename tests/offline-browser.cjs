// The installed site without a connection, over a real local server. Build first.
const { chromium } = require('playwright')
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' }
// A second release with other file names and one renamed spell, as a real deployment would have. Every script and
// the catalog get a new name, and so does each mention of them.
const assets = fs.readdirSync('dist/assets'), renamed = assets.filter((f) => /^(?!pdf).*\.js$|^catalog-.*\.json$/.test(f)), data = renamed.find((f) => f.startsWith('catalog-'))
const next = (f) => f.replace(/-[^.]+\./, '-second' + renamed.indexOf(f) + '.').replace(/catalog-second\d+/, 'catalog-second')
const read = (f) => fs.readFileSync(path.join('dist', f), 'utf8')
const updated = (text) => renamed.reduce((t, f) => t.replaceAll(f, next(f)), text)
const second = Object.fromEntries([['/index.html', updated(read('index.html'))], ...renamed.map((f) => ['/assets/' + next(f), f === data ? read('assets/' + f).replace('"name":"Shield"', '"name":"Shield Second Edition"') : updated(read('assets/' + f))])])
let release = 1, broken = false
const server = http.createServer((req, res) => {
  let name = new URL(req.url, 'http://x').pathname
  if (name === '/') name = '/index.html'
  if (broken && name.startsWith('/assets/')) return res.writeHead(503).end()
  // Files of the other release are gone, as they are after a deployment.
  if (release === 2 && renamed.some((f) => name.endsWith(f))) return res.writeHead(404).end()
  if (release === 2 && second[name]) return res.writeHead(200, { 'Content-Type': types[path.extname(name)] }).end(second[name])
  const file = path.join('dist', path.normalize(name === '/' ? '/index.html' : name))
  if (!fs.existsSync(file)) return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file))
})
;(async () => {
  await new Promise((r) => server.listen(4178, r))
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
  try {
    const context = await browser.newContext()
    const page = await context.newPage()
    page.setDefaultTimeout(8000)
    const changed = { spell: { id: 'fireball', name: 'Fireball of Testing', level: 3, school: 'Evocation', castingTime: 'Action', range: '1 mile', duration: 'Instantaneous', components: { verbal: true, somatic: true, material: false, cost: 0, consumed: false }, classes: ['Wizard'], description: 'Changed.', source: 'XPHB', edition: '2024', content: 'Homebrew', aliases: [] }, hidden: false }
    let online = true
    await page.route('https://firestore.googleapis.com/**', (route) =>
      online ? route.fulfill({ json: { documents: [{ name: 'x/fireball', updateTime: 't', fields: { data: { stringValue: JSON.stringify(changed) } } }] }, headers: { 'Access-Control-Allow-Origin': '*' } }) : route.abort())
    await page.goto('http://localhost:4178/')
    await page.locator('.spellName').first().waitFor()
    for (let tries = 0; ; tries++) {
      const names = await page.evaluate(async () => (await (await caches.open('spelling-bee-v2')).keys()).map((r) => r.url))
      if (['.js', '.css', '.json'].every((e) => names.some((n) => n.includes('/assets/') && n.endsWith(e)))) break
      assert.ok(tries < 40, 'the built files were not saved')
      await page.waitForTimeout(200)
    }
    const files = () => page.evaluate(async () => (await (await caches.open('spelling-bee-v2')).keys()).map((r) => r.url))
    const until = async (what, check) => {
      for (let tries = 0; !(await check()); tries++) {
        assert.ok(tries < 40, what)
        await page.waitForTimeout(200)
      }
    }
    const search = (text) => page.getByLabel('Search spells').fill(text)
    const shown = (id) => page.locator('#row-' + id)
    // A new release shows on the next visit although the old one is saved, and then works offline too.
    release = 2
    await page.reload()
    await search('Shield Second')
    await shown('shield').waitFor()
    await until('the new release was not saved', async () => (await files()).some((f) => f.includes('catalog-second')) && !(await files()).some((f) => f.includes(data)))
    await context.setOffline(true)
    server.closeAllConnections()
    await page.reload()
    await search('Shield Second')
    await shown('shield').waitFor()
    await context.setOffline(false)

    // A rollback shows at once as well.
    release = 1
    await page.reload()
    await search('Shield')
    await shown('shield').waitFor()
    assert.doesNotMatch(await shown('shield').innerText(), /Second/)
    await until('the rollback was not saved', async () => (await files()).some((f) => f.includes(data)) && !(await files()).some((f) => f.includes('catalog-second')))

    // A release that fails halfway doesn't cost the player the copy that works.
    release = 2
    broken = true
    await page.reload().catch(() => {})
    await page.waitForTimeout(300)
    broken = false
    await context.setOffline(true)
    server.closeAllConnections()
    await page.reload()
    await search('Shield')
    await shown('shield').waitFor()
    await context.setOffline(false)
    release = 1
    await page.reload()

    // DM changes are read fresh on every visit, and again on returning to a tab that stayed open.
    changed.spell.name = 'Fireball of Tuesday'
    await page.reload()
    await search('Fireball of Tuesday')
    await shown('fireball').waitFor()
    changed.spell.name = 'Fireball of Friday'
    await page.evaluate(() => {
      const now = Date.now
      Date.now = () => now() + 6 * 60000
      dispatchEvent(new Event('focus'))
    })
    await search('Fireball of Friday')
    await shown('fireball').waitFor()
    changed.spell.name = 'Fireball of Testing'
    await search('')
    await page.reload()
    await page.locator('.spellName').first().waitFor()

    online = false
    await context.setOffline(true)
    server.closeAllConnections()
    await page.reload()
    await page.locator('.spellName').first().waitFor()
    await page.getByText(/Showing the rules saved on/).waitFor()
    await page.getByLabel('Search spells').fill('Fireball of Testing')
    await page.locator('#row-fireball').waitFor()
    await page.locator('.beeLaunch').click()
    await page.getByRole('button', { name: 'Switch to local only' }).click()
    await page.getByLabel('Your question').fill('turn invisible')
    await page.getByRole('button', { name: /Find spells/ }).click()
    await page.locator('.beeResults').waitFor()
    assert.ok(await page.locator('.spell').count())
    // The rulebook was kept too, although nobody had asked about the rules yet.
    await page.locator('.beeLaunch').click()
    await page.locator('.beeChat').getByRole('button', { name: 'Close' }).click()
    await page.getByRole('button', { name: 'Tools', exact: true }).first().click()
    await page.getByRole('button', { name: /Rules Assistant/ }).click()
    await page.getByLabel('Your rules question').fill('What does the prone condition do?')
    await page.getByRole('button', { name: 'Ask', exact: true }).click()
    await page.locator('.ruling blockquote').first().waitFor()
    // Back online, the open page returns to the live rules by itself.
    changed.spell.name = 'Fireball of Sunday'
    online = true
    await context.setOffline(false)
    await page.evaluate(() => {
      document.querySelector('dialog[open]')?.close()
      const now = Date.now
      Date.now = () => now() + 10000
      dispatchEvent(new Event('online'))
    })
    await page.getByText(/Showing the rules saved on/).waitFor({ state: 'detached' })
    console.log('Offline checks passed.')
  } finally {
    await browser.close()
    server.close()
  }
})().catch((error) => { console.error(error); process.exitCode = 1 })
