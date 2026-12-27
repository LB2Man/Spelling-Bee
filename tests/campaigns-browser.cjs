// Campaigns from sign-up to deletion, in a real browser, against the Firestore emulator with this repository's
// rules. Signing in is imitated here. Nothing reaches the real project.
const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  axe = require('node:fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'),
  path = require('node:path')
const base = 'http://localhost:4177/'
;(async () => {
  const { start, clear, token, ownerUid, port } = await import('./rules/emulator.mjs')
  const emulator = await start()
  await clear()
  const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
  const errors = [],
    accounts = new Map([['owner@example.com', { uid: ownerUid, verified: true }]])
  const cors = { 'Access-Control-Allow-Origin': '*' }
  let down = false
  const asked = [],
    people = []
  /** Each person has their own browser. */
  async function person(name, viewport = { width: 1200, height: 900 }) {
    const context = await b.newContext({ serviceWorkers: 'block', viewport, permissions: ['clipboard-read', 'clipboard-write'] }),
      page = await context.newPage()
    page.on('pageerror', (e) => errors.push(name + ': ' + e))
    page.setDefaultTimeout(6000)
    await context.route('**/*', async (route) => {
      const request = route.request(),
        url = new URL(request.url())
      if (request.method() === 'OPTIONS') return route.fulfill({ headers: { ...cors, 'Access-Control-Allow-Headers': '*' } })
      if (url.hostname === 'firestore.googleapis.com') {
        if (down) return route.abort()
        const answer = await fetch('http://127.0.0.1:' + port + url.pathname + url.search, {
          method: request.method(),
          headers: { 'content-type': 'application/json', ...(request.headers().authorization && { authorization: request.headers().authorization }) },
          body: request.postData() || undefined,
        })
        return route.fulfill({ status: answer.status, body: await answer.text(), headers: { ...cors, 'content-type': 'application/json' } })
      }
      if (url.hostname === 'securetoken.googleapis.com') {
        if (down) return route.abort()
        const email = new URLSearchParams(request.postData()).get('refresh_token'),
          found = accounts.get(email)
        return found ? route.fulfill({ json: { id_token: token(found.uid, { email, email_verified: found.verified }), refresh_token: email, expires_in: '3600' }, headers: cors }) : route.fulfill({ status: 400, json: {}, headers: cors })
      }
      if (url.hostname === 'identitytoolkit.googleapis.com') {
        const method = url.pathname.split(':').pop(),
          body = request.postDataJSON()
        if (method === 'sendOobCode') return route.fulfill({ json: {}, headers: cors })
        if (method === 'delete') {
          for (const [email] of accounts) if (email.startsWith(name)) accounts.delete(email)
          return route.fulfill({ json: {}, headers: cors })
        }
        if (method === 'signUp') accounts.set(body.email, { uid: 'uid' + body.email.split('@')[0], verified: false })
        const found = accounts.get(body.email)
        if (!found || body.password === 'wrong') return route.fulfill({ status: 400, json: { error: { message: 'INVALID_LOGIN_CREDENTIALS' } }, headers: cors })
        return route.fulfill({ json: { localId: found.uid, email: body.email, idToken: token(found.uid, { email: body.email, email_verified: found.verified }), refreshToken: body.email, expiresIn: '3600' }, headers: cors })
      }
      if (url.pathname.startsWith('/api/')) {
        asked.push(request.postDataJSON())
        return route.fulfill({ status: 503, json: { code: 'outage' } })
      }
      if (url.origin !== new URL(base).origin) {
        errors.push('External request ' + url.origin)
        return route.abort()
      }
      const root = path.resolve('dist'),
        file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
      return file.startsWith(root + path.sep) ? route.fulfill({ path: file }) : route.abort()
    })
    const box = page.locator('dialog[open]'),
      click = (label) => box.getByRole('button', { name: label, exact: true }).first().click(),
      fill = (label, text) => box.getByLabel(label).first().fill(text)
    const me = {
      page, box, click, fill,
      go: async (to = '?all=1') => {
        await page.goto('about:blank')
        await page.goto(base + to)
        await page.locator('.row').first().waitFor()
      },
      settled: async () => {
        await page.waitForLoadState('load')
        await page.locator('.row').first().waitFor()
      },
      campaigns: () => page.locator('button.campaign').click(),
      sign: async (create) => {
        if (create) await click('Create an account')
        await fill('Email', name + '@example.com')
        await fill('Password', 'honeycomb')
        await click(create ? 'Create account' : 'Sign in')
        await box.locator('.accountBar').waitFor()
      },
      spell: async (query) => {
        await page.getByRole('textbox', { name: 'Search spells' }).fill(query)
        await page.waitForTimeout(250)
        return page.locator('.spellName').allInnerTexts()
      },
      read: async (query) => {
        await page.goto(base + '?spell=' + query)
        await page.locator('.detailActions').first().waitFor()
        return page.locator('main').innerText()
      },
      snap: async (label) => {
        await page.locator('dialog[open]').waitFor()
        await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))))
        await page.evaluate(axe)
        const found = await page.evaluate(() => window.axe.run('dialog[open]', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }))
        assert.deepEqual(found.violations.map((v) => v.id + ' ' + v.nodes[0].target), [], label)
        if (!process.env.QA_DIR) return
        await page.waitForTimeout(300)
        await page.screenshot({ path: path.join(process.env.QA_DIR, 'campaign-' + label + '.png') })
      },
      edit: async (query, description) => {
        await page.locator('#dm-panel').evaluate((e) => e.click())
        await fill('Find a spell to edit', query)
        await box.locator('.editList button').first().click()
        await fill('Description', description)
        await fill('Quick summary', description)
        await click('Publish')
        await click('Publish changes')
        await box.getByText(' published.').waitFor()
        await click('Close')
      },
    }
    people.push([name, page])
    return me
  }
  try {
    const [owner, mira, noa, ann, bob] = await Promise.all(['owner', 'mira', 'noa', 'ann', 'bob'].map((n) => person(n, n === 'bob' ? { width: 390, height: 780 } : undefined)))

    // The owner's published change is there before anything else, as on the live site.
    await owner.go('?dm')
    await owner.fill('Email', 'owner@example.com')
    await owner.fill('Password', 'wrong')
    await owner.click('Sign in')
    await owner.box.getByText('The email or password is wrong.').waitFor()
    await owner.fill('Password', 'honeycomb')
    await owner.click('Sign in')
    await owner.click('Close')
    await owner.edit('Ice Knife', 'The owner’s ice knife deals 1d10 cold damage.')

    // Asking to become a DM.
    const become = async (dm, who, campaign) => {
      await dm.go()
      await dm.campaigns()
      await dm.snap('signin')
      await dm.sign(true)
      await dm.click('Become a DM')
      await dm.click('Send confirmation email')
      accounts.get(who + '@example.com').verified = true
      await dm.click('I’ve confirmed it')
      await dm.fill('Your name', who)
      await dm.fill('Campaign name', campaign)
      await dm.fill('What would you like to do?', 'Run a weekly game')
      await dm.click('Send request')
      await dm.box.getByText('Your request was sent').waitFor()
    }
    await Promise.all([become(mira, 'mira', 'Honey Coast'), become(noa, 'noa', 'Iron Hive')])
    await owner.campaigns()
    await owner.click('Administration (2)')
    await owner.box.getByText('Run a weekly game').first().waitFor()
    await owner.snap('admin')
    await owner.click('Approve')
    await owner.box.getByText('Withdraw access').first().waitFor()
    await owner.click('Approve')
    await owner.box.getByText('No requests are waiting.').waitFor()
    await owner.click('Close')

    // Two campaigns, each with its own Fireball.
    const link = {}
    const build = async (dm, who, campaign, fireball) => {
      await dm.go()
      await dm.campaigns()
      await dm.click('New campaign')
      await dm.fill('Campaign name', campaign)
      await dm.fill('Your name, shown to players', who)
      await dm.click('Create campaign')
      await dm.click('Create invitation link')
      link[who] = await dm.box.getByLabel(/Anyone with this link/).inputValue()
      await dm.fill('Only you can open these', 'Secret of ' + campaign)
      await dm.click('Save notes')
      await dm.page.getByText('Notes saved').waitFor()
      await dm.snap('manage')
      await dm.click('Open this campaign')
      await dm.page.locator('button.campaign', { hasText: campaign }).waitFor()
      await dm.settled()
      await dm.edit('Fireball', fireball)
    }
    await Promise.all([build(mira, 'mira', 'Honey Coast', 'Mira’s fireball deals 6d6 fire damage.'), build(noa, 'noa', 'Iron Hive', 'Noa’s fireball deals 12d6 fire damage.')])
    assert.match(link.mira, /#join=uidmira_[a-z0-9]{12}\.[a-z0-9]{16}$/)

    // Mira also adds a spell of her campaign's own.
    await mira.page.locator('#dm-panel').evaluate((e) => e.click())
    await mira.click('New spell')
    await mira.fill('Spell name', 'Nectar Ward')
    await mira.fill('Description', 'Golden nectar shields one creature you touch, which gains 10 temporary hit points.')
    await mira.fill('Quick summary', 'Touch: 10 temporary hit points.')
    await mira.click('Publish')
    await mira.click('Publish changes')
    await mira.box.getByText('Nectar Ward published.').waitFor()
    await mira.click('Close')

    // A draft stays with the DM, and history remembers what was published.
    await noa.page.locator('#dm-panel').evaluate((e) => e.click())
    await noa.fill('Find a spell to edit', 'Fireball')
    await noa.box.locator('.editList button').first().click()
    await noa.fill('Description', 'A secret draft with 20d6 fire damage.')
    await noa.snap('editor')
    await noa.click('Save draft')
    await noa.box.getByText(/Draft of Fireball saved/).waitFor()
    await noa.box.locator('.editList button').first().click()
    await noa.box.getByText(/You are editing a draft/).waitFor()
    await noa.click('History')
    await noa.box.locator('.people li').first().getByText('Published').waitFor()
    await noa.snap('history')
    await noa.click('Back')
    await noa.click('Close')

    // Players join by link.
    const enter = async (player, who, to, campaign) => {
      await player.go('?all=1' + to.slice(to.indexOf('#')))
      await player.box.getByText('You’ve been invited').waitFor()
      assert.ok(!player.page.url().includes('join'), 'the invitation stays out of the address')
      await player.fill('Email', who + '@example.com')
      await player.fill('Password', 'honeycomb')
      await player.click('Create account')
      await player.fill('Your name, shown to the DM', who)
      await player.snap('join-' + who)
      await player.click('Join campaign')
      await player.page.locator('button.campaign[aria-label="Campaign: ' + campaign + '"]').waitFor()
      await player.settled()
    }
    await Promise.all([enter(ann, 'ann', link.mira, 'Honey Coast'), enter(bob, 'bob', link.noa, 'Iron Hive')])
    const [annSees, bobSees] = await Promise.all([ann.read('fireball'), bob.read('fireball')])
    assert.match(annSees, /Mira’s fireball/)
    assert.doesNotMatch(annSees, /Noa/)
    assert.match(bobSees, /Noa’s fireball/)
    assert.doesNotMatch(bobSees, /Mira|secret draft/)
    assert.match(await ann.read('ice-knife'), /owner’s ice knife/, 'the shared library still applies')
    assert.deepEqual(await bob.spell('Nectar Ward'), [], 'homebrew of another campaign')
    assert.ok(await bob.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'phone overflow')
    await bob.campaigns()
    await bob.box.locator('.place').nth(1).waitFor()
    await bob.snap('phone')
    await bob.click('Close')

    // Someone outside both sees the standard spell.
    const guest = await person('guest')
    assert.match((await guest.go(), await guest.read('fireball')), /A bright streak/)
    await guest.go()
    assert.deepEqual(await guest.spell('Nectar Ward'), [])

    // Beeatrice recommends from the campaign, and keeps the conversation there.
    await ann.go()
    const ask = async (who, question) => {
      await who.page.getByRole('button', { name: /Ask Beeatrice/ }).first().click()
      await who.page.waitForTimeout(400)
      await who.box.locator('textarea').fill(question)
      await who.box.locator('textarea').press('Control+Enter')
      await who.page.locator('#beeResults').waitFor()
    }
    await ask(ann, 'golden nectar that shields a friend')
    assert.match((await ann.page.locator('.spellName').allInnerTexts()).join(), /Nectar Ward/)
    assert.ok(asked.at(-1).options.some((o) => o[0] === 'Nectar Ward'))

    // Back in the standard library, nothing of the campaign is left.
    await ann.campaigns()
    await ann.click('Leave')
    await ann.click('Cancel')
    await ann.box.locator('.place').first().click()
    await ann.page.locator('button.campaign[aria-label="Campaigns"]').waitFor()
    await ann.settled()
    assert.equal(await ann.page.locator('#beeResults').count(), 0)
    assert.deepEqual(await ann.spell('Nectar Ward'), [])
    const stored = await ann.page.evaluate(() => Object.entries(localStorage).filter(([k]) => k !== 'bee:finder:v1').map(([, v]) => v).join())
    assert.doesNotMatch(stored, /Mira’s fireball|nectar shields/i)
    await ann.page.getByRole('button', { name: /Ask Beeatrice/ }).first().click()
    await ann.page.waitForTimeout(300)
    assert.doesNotMatch(await ann.box.innerText(), /golden nectar/)
    await ann.box.locator('textarea').fill('golden nectar that shields a friend')
    await ann.box.locator('textarea').press('Control+Enter')
    await ann.page.waitForTimeout(800)
    assert.ok(!asked.at(-1).options.some((o) => o[0] === 'Nectar Ward'), 'the standard library knows nothing of it')
    assert.match(await ann.read('fireball'), /A bright streak/)
    await ann.go()
    await ann.campaigns()
    await ann.box.locator('.place', { hasText: 'Honey Coast' }).click()
    await ann.page.locator('button.campaign[aria-label="Campaign: Honey Coast"]').waitFor()
    await ann.settled()

    // Without a connection, the last copy still shows.
    down = true
    await ann.page.goto('about:blank')
    assert.match(await ann.read('fireball'), /Mira’s fireball/)
    await ann.page.getByText(/Can’t reach Honey Coast/).waitFor()
    down = false

    // A change by the DM reaches the player, and two DM windows can't overwrite each other.
    const second = await person('mira')
    await second.go('?dm')
    await second.fill('Email', 'mira@example.com')
    await second.fill('Password', 'honeycomb')
    await second.click('Sign in')
    await second.click('Open campaigns')
    await second.box.locator('.place', { hasText: 'Honey Coast' }).click()
    await second.page.locator('button.campaign', { hasText: 'Honey Coast' }).waitFor()
    await second.settled()
    await mira.edit('Fireball', 'Mira’s new fireball deals 7d6 fire damage.')
    await second.page.locator('#dm-panel').evaluate((e) => e.click())
    await second.fill('Find a spell to edit', 'Fireball')
    await second.box.locator('.editList button').first().click()
    await second.fill('Description', 'A lost edit')
    await second.click('Publish')
    await second.click('Publish changes')
    await second.box.getByText(/changed elsewhere/).waitFor()
    await ann.read('fireball')
    // The saved copy shows first, and the new version replaces it.
    await ann.page.getByText(/new fireball deals 7d6/).first().waitFor()

    // Reporting, which the owner reviews.
    await ann.page.getByRole('button', { name: 'Report', exact: true }).click()
    await ann.fill('What is wrong with it?', 'Not suitable for the table')
    await ann.click('Send report')
    await ann.page.getByText('Reported to the site owner').waitFor()
    await owner.go()
    await owner.campaigns()
    await owner.click('Administration (1)')
    await owner.box.getByText('Not suitable for the table').waitFor()
    await owner.click('Dismiss')
    await owner.box.getByText('Nothing was reported.').waitFor()

    // Removing a player ends their access at once, also with the old link.
    await mira.campaigns()
    await mira.click('Manage')
    await mira.click('Remove')
    await mira.click('Remove')
    await mira.box.getByText('Let back in').waitFor()
    await ann.page.goto('about:blank')
    await ann.page.goto(base + '?all=1')
    await ann.page.getByText(/You no longer have access to Honey Coast/).waitFor()
    assert.match(await ann.read('fireball'), /A bright streak/)
    await ann.go('?all=1' + link.mira.slice(link.mira.indexOf('#')))
    await ann.fill('Your name, shown to the DM', 'ann')
    await ann.click('Join campaign')
    await ann.box.getByText('This invitation no longer works.').waitFor()
    await ann.click('Delete account')
    await ann.click('Delete account')
    await ann.page.getByText('Your account was deleted.').waitFor()

    // The owner withdraws access. The DM can no longer change anything, and the players keep playing.
    await owner.box.getByText('noa@example.com').waitFor()
    await owner.box.locator('li', { hasText: 'noa@example.com' }).getByRole('button').click()
    await owner.box.locator('li', { hasText: 'noa@example.com' }).getByRole('button', { name: 'Withdraw access' }).click()
    await owner.page.getByText('Access withdrawn').waitFor()
    await noa.page.locator('#dm-panel').evaluate((e) => e.click())
    await noa.fill('Find a spell to edit', 'Fireball')
    await noa.box.locator('.editList button').first().click()
    await noa.fill('Description', 'After losing access')
    await noa.click('Publish')
    await noa.click('Publish changes')
    await noa.box.getByText('You don’t have access to this.').waitFor()
    assert.match(await bob.read('fireball'), /Noa’s fireball/)
    // Closing a campaign stops it for them too.
    await owner.box.locator('li', { hasText: 'Iron Hive' }).getByRole('button', { name: 'Close', exact: true }).click()
    await owner.box.locator('li', { hasText: 'Iron Hive' }).getByRole('button', { name: 'Close', exact: true }).click()
    await owner.page.getByText('Iron Hive is closed').waitFor()
    await bob.page.goto(base + '?all=1')
    await bob.page.getByText(/You no longer have access to Iron Hive/).waitFor()

    // The owner moves their own changes into a campaign, so everyone else gets the original back.
    await owner.click('All campaigns')
    await owner.click('New campaign')
    await owner.fill('Campaign name', 'Owner’s Table')
    await owner.fill('Your name, shown to players', 'Owner')
    await owner.click('Create campaign')
    await owner.click('Copy them here')
    await owner.page.getByText('1 spell copied').waitFor()
    await owner.click('Close')
    await owner.page.locator('#dm-panel').evaluate((e) => e.click())
    await owner.fill('Find a spell to edit', 'Ice Knife')
    await owner.box.locator('.editList button').first().click()
    await owner.click('Restore original')
    await owner.click('Restore original')
    await owner.box.getByText('Ice Knife restored.').waitFor()
    await owner.click('Close')
    assert.doesNotMatch(await guest.read('ice-knife'), /owner’s ice knife/)
    await owner.campaigns()
    await owner.box.locator('.place', { hasText: 'Owner’s Table' }).click()
    await owner.page.locator('button.campaign[aria-label="Campaign: Owner’s Table"]').waitFor()
    await owner.settled()
    assert.match(await owner.read('ice-knife'), /owner’s ice knife/)

    // Deleting a campaign, then signing out.
    await mira.click('Delete campaign')
    await mira.click('Delete campaign')
    await mira.page.getByText('Honey Coast was deleted.').waitFor()
    await mira.campaigns()
    await mira.click('Sign out')
    await mira.box.getByText('Everything else works without one.').waitFor()
    assert.equal(await mira.page.evaluate(() => localStorage.getItem('bee:session')), null)
    assert.deepEqual(errors, [])
    console.log('Passed: DM approval, two campaigns with their own Fireball, joining, switching, offline copy, conflicts, reports, removal, withdrawal, closing and deletion')
  } catch (e) {
    if (process.env.QA_DIR) for (const [name, page] of people) await page.screenshot({ path: path.join(process.env.QA_DIR, 'failed-' + name + '.png') }).catch(() => {})
    throw e
  } finally {
    await b.close()
    emulator.stop()
  }
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
