// The whole site on emulated phones and a small tablet: nothing wider than the screen, nothing too small to tap
// and no field that makes an iPhone zoom in. Chromium emulates the screens, not Safari itself. Build first.
const { chromium, devices } = require('playwright')
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const base = 'http://localhost:4176/'
const phones = ['iPhone SE', 'iPhone 13 Mini', 'iPhone 15', 'iPhone 15 Pro Max', 'iPhone 15 landscape', 'Pixel 7', 'Galaxy S9+', 'iPad Mini']
/** Runs in the page. Looks at the open dialog, or at the page when none is open. */
function problems() {
  const open = [...document.querySelectorAll('dialog[open]')].at(-1), scope = open || document.body, out = []
  if (document.documentElement.scrollWidth > innerWidth) out.push('page is ' + document.documentElement.scrollWidth + ' wide on ' + innerWidth)
  const scrolls = (e) => { for (let p = e.parentElement; p && p !== scope.parentElement; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return true }
  for (const e of scope.querySelectorAll('button,a,select,input,textarea,summary,[role=button]')) {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.type === 'file') continue
    const box = e.getBoundingClientRect(), tap = e.closest('label')?.getBoundingClientRect() || box
    if (!box.width || !box.height) continue
    const name = e.tagName.toLowerCase() + ' "' + (e.getAttribute('aria-label') || e.innerText || e.name || '').trim().slice(0, 40) + '"'
    if ((box.left < -1 || box.right > innerWidth + 1) && !scrolls(e)) out.push(name + ' leaves the screen')
    // Links inside a sentence may be as small as their text.
    const inline = e.tagName === 'A' && getComputedStyle(e).display === 'inline'
    if (!inline && Math.min(Math.max(box.width, tap.width), Math.max(box.height, tap.height)) < 24) out.push(name + ' is only ' + Math.round(tap.width) + '×' + Math.round(tap.height))
    if (/^(?:INPUT|TEXTAREA|SELECT)$/.test(e.tagName) && !/checkbox|radio/.test(e.type) && parseFloat(getComputedStyle(e).fontSize) < 16) out.push(name + ' has ' + getComputedStyle(e).fontSize + ' text, so iPhones zoom in')
  }
  return [...new Set(out)]
}
;(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true })
  const found = []
  try {
    for (const phone of phones) {
      const { defaultBrowserType, ...device } = devices[phone]
      const context = await browser.newContext({ ...device, serviceWorkers: 'block' })
      const page = await context.newPage()
      page.setDefaultTimeout(8000)
      page.on('pageerror', (e) => found.push(phone + ': ' + e))
      await page.route('**/*', (route) => {
        const url = new URL(route.request().url())
        if (url.hostname === 'firestore.googleapis.com') return route.fulfill({ json: { documents: [] }, headers: { 'Access-Control-Allow-Origin': '*' } })
        if (url.pathname === '/api/beeatrice') return route.fulfill({ json: { kind: 'recommend', message: '', picks: [0, 1, 2].map((index) => ({ index, why: 'It suits you.', quote: '' })), more: [3, 4, 5] } })
        if (url.origin !== new URL(base).origin) return route.abort()
        return route.fulfill({ path: path.resolve('dist', '.' + (url.pathname === '/' ? '/index.html' : url.pathname)) })
      })
      const check = async (screen) => {
        await page.waitForTimeout(320)
        for (const p of await page.evaluate(problems)) found.push(phone + ', ' + screen + ': ' + p)
        if (process.env.QA_DIR) await page.screenshot({ path: path.join(process.env.QA_DIR, 'phone-' + (phone + '-' + screen).replace(/\W+/g, '-') + '.png') })
      }
      const close = () => page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()))
      const button = (name) => page.getByRole('button', { name }).first()
      await page.goto(base)
      await page.locator('.spellName').first().waitFor()
      await check('library')
      await page.getByLabel('Search spells').fill('fire')
      await page.locator('#row-fireball .spellName').tap()
      await page.locator('#row-fireball').getByRole('button', { name: 'Compare', exact: true }).tap()
      await check('spell')
      await page.locator('#row-fire-bolt .spellName').tap()
      await page.locator('#row-fire-bolt').getByRole('button', { name: 'Compare', exact: true }).tap()
      await button(/^Compare 2/).tap()
      await check('compare')
      const table = await page.locator('.compareScroll').boundingBox()
      if (table.height < 150) found.push(phone + ', compare: the table is only ' + Math.round(table.height) + ' high')
      await close()
      await button(/^Clear/).tap()
      await page.getByRole('button', { name: /filters/i }).filter({ visible: true }).first().tap()
      await page.locator('dialog[open]').waitFor()
      await page.locator('dialog[open]').evaluate((d) => d.querySelectorAll('details').forEach((e) => (e.open = true)))
      await check('filters')
      await close()
      await page.locator('.beeLaunch').tap()
      await check('beeatrice')
      await page.getByLabel('Your question').fill('I am a level 7 wizard who loves ice magic')
      await button(/Find spells/).tap()
      await page.locator('.beeResults').waitFor()
      await check('results')
      await page.locator('.beeLaunch').tap()
      await check('conversation')
      await page.locator('.beeChat').getByLabel('Character', { exact: true }).selectOption('new')
      await check('character')
      await close()
      await page.goto(base + '?books')
      await page.locator('header').first().waitFor()
      await check('spellbooks')
      await button(/DM/).tap()
      await check('dm')
      await context.close()
    }
    assert.deepEqual(found, [])
    console.log('Phone checks passed on ' + phones.join(', ') + '.')
  } catch (error) {
    if (found.length) console.error([...new Set(found)].join('\n'))
    throw error
  } finally {
    await browser.close()
  }
})().catch((error) => { console.error(String(error).slice(0, 400)); process.exitCode = 1 })
