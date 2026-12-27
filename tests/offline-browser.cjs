// The installed site without a connection, over a real local server. Build first.
const { chromium } = require('playwright')
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' }
const server = http.createServer((req, res) => {
  const name = new URL(req.url, 'http://x').pathname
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
      const names = await page.evaluate(async () => (await (await caches.open('spelling-bee-v1')).keys()).map((r) => r.url))
      if (['.js', '.css', '.json'].every((e) => names.some((n) => n.includes('/assets/') && n.endsWith(e)))) break
      assert.ok(tries < 40, 'the built files were not saved')
      await page.waitForTimeout(200)
    }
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
    console.log('Offline checks passed.')
  } finally {
    await browser.close()
    server.close()
  }
})().catch((error) => { console.error(error); process.exitCode = 1 })
