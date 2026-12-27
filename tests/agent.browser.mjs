import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { once } from 'node:events'
import { chromium } from 'playwright-core'
import { start } from '../dist/src/server.mjs'
import { dirFor } from '../dist/src/catalog.mjs'

test(
  'an agent can inspect comparisons, locate additions and decline a review write',
  { timeout: 20000 },
  async (context) => {
    const project = mkdtempSync(join(tmpdir(), 'agent-viewer-'))
    const dir = join(project, '.state-prototype', 'checkout')
    const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
    context.after(async () => {
      await browser.close()
      rmSync(project, { recursive: true, force: true })
    })
    execFileSync(process.execPath, [resolve('cli.mjs'), 'init', dir, '--stack', 'vanilla'], { cwd: project })
    writeFileSync(join(dir, 'before/frame.html'), '<main><h1>Cart</h1></main>')
    writeFileSync(join(dir, 'after/frame.html'), '<main><h1>Basket</h1><button>Pay</button></main>')
    const server = await start(project)
    context.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const page = await browser.newPage()
    page.setDefaultTimeout(3500)
    await page.goto('http://127.0.0.1:' + server.address().port + '/?flow=checkout')
    await page.waitForFunction(() => window.agent?.snapshot().some((item) => item.label === 'Expand preview'))
    const step = async (ref, ...args) => {
      const result = await page.evaluate(
        ({ ref, args }) =>
          window.agent.act({ steps: [{ ref, action: args.length ? 'setValue' : 'press', args }] }),
        { ref, args },
      )
      assert.ok(result.ok, JSON.stringify(result).slice(0, 440))
    }
    await step('Expand preview')
    await step('Comparison mode', 'split')
    await step('Changes')
    await page.waitForFunction(() => window.reviewSnapshot?.().measurements?.changes?.length)
    const report = await page.evaluate(() => window.reviewSnapshot())
    assert.equal(report.view, 'split')
    assert.ok(
      report.measurements.changes.some((row) =>
        row.changes.some((change) => change.from === 'Cart' && change.to === 'Basket'),
      ),
    )
    const controls = await page.evaluate(() => window.agent.snapshot())
    assert.ok(controls.some((control) => control.label?.includes('from Cart to Basket')))
    assert.ok(!controls.some((control) => control.label === 'Expand preview'))
    const edited = page.getByRole('radio', { name: 'Edited' })
    await edited.focus()
    await edited.press('ArrowRight')
    await page.waitForFunction(() => window.reviewSnapshot().filter === 'added')
    const locate = await page.evaluate(() =>
      window.agent
        .snapshot()
        .find((item) => item.label?.startsWith('Locate added') && item.label.includes('Pay')),
    )
    assert.ok(locate)
    await step('Comparison mode', 'before')
    await step(locate.ref)
    await page.waitForFunction(() => window.reviewSnapshot().view === 'after')
    await step('Preview width', '390')
    await page.waitForFunction(() => window.reviewSnapshot().width === 390)
    const restored = await browser.newPage({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' })
    await restored.addInitScript({ path: resolve('node_modules/axe-core/axe.min.js') })
    await restored.goto(page.url())
    await restored.waitForFunction(() => window.reviewSnapshot?.().measurements?.changes?.length)
    const snapshot = await restored.evaluate(() => window.reviewSnapshot())
    assert.equal(snapshot.width, 390)
    assert.equal(snapshot.view, 'after')
    assert.equal(snapshot.panel, 'changes')
    const dialogView = restored.locator('dialog[open]')
    for (const theme of ['light', 'dark']) {
      if (theme === 'dark') await dialogView.getByLabel('Switch to dark mode').click()
      await restored.waitForFunction(() => window.reviewSnapshot?.().measurements?.changes?.length)
      const issues = await restored.evaluate(async () => {
        const result = await window.axe.run(document.querySelector('dialog[open]'), {
          iframes: false,
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
        })
        return result.violations.map((issue) => [issue.id, issue.nodes.map((node) => node.target)])
      })
      assert.deepEqual(issues, [], theme)
    }
    const viewport = restored.getByRole('region', { name: 'Preview viewport' })
    await viewport.focus()
    await viewport.press('ArrowRight')
    await restored.waitForFunction(() => document.activeElement.scrollLeft > 0)
    await restored.close()
    const confirm = once(page, 'dialog')
    const action = page.evaluate(() =>
      window.agent.act({ steps: [{ ref: 'Mark reviewed', action: 'press' }] }),
    )
    const [dialog] = await confirm
    await dialog.dismiss()
    assert.equal((await action).ok, false)
    assert.equal(await page.getByLabel('Mark reviewed').getAttribute('aria-pressed'), 'false')
    await step('Toggle Notes')
    const note = page.getByPlaceholder('What should change?')
    await note.fill('Keep the cart title')
    await step('Back to flow')
    await page.getByText('Unsaved', { exact: true }).waitFor()
    await step('Expand preview')
    await step('Toggle Notes')
    assert.equal(await note.inputValue(), 'Keep the cart title')
    await page.getByText('Unsaved note').waitFor()
    // A delayed write must never clear a newer edit or advance its saved revision.
    const pending = Promise.withResolvers()
    const release = Promise.withResolvers()
    await page.route(
      '**/feedback?*',
      async (route) => {
        pending.resolve()
        await release.promise
        await route.continue()
      },
      { times: 1 },
    )
    const save = page.getByRole('button', { name: 'Save feedback' })
    await save.click()
    await pending.promise
    await note.fill('Keep the cart title and item count')
    release.resolve()
    await page.getByText('Unsaved note').waitFor()
    await page.waitForFunction(() => !document.querySelector('.note button').disabled)
    assert.equal(await note.inputValue(), 'Keep the cart title and item count')
    await save.click()
    await page.getByText('Saved locally').waitFor()
    const persisted = JSON.parse(execFileSync(process.execPath, [resolve('cli.mjs'), 'feedback', dir]))
    assert.deepEqual(Object.values(persisted.notes), ['Keep the cart title and item count'])
    await step('Back to flow')
    await page.waitForFunction(() => !window.reviewSnapshot)
    assert.equal(
      await page.evaluate(() => document.activeElement.getAttribute('aria-label')),
      'Expand preview',
    )
  },
)

test(
  'Run flow follows edges, waits for decisions and keeps the path through a retry',
  { timeout: 20000 },
  async (context) => {
    const project = mkdtempSync(join(tmpdir(), 'playback-'))
    const dir = join(project, '.state-prototype', 'order')
    const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
    context.after(async () => {
      await browser.close()
      rmSync(project, { recursive: true, force: true })
    })
    const inventory = join(project, 'states.json')
    const states = [
      { id: 'idle', label: 'Idle', transitions: [{ action: 'Submit', to: 'pending' }] },
      { id: 'done', label: 'Complete', transitions: [] },
      {
        id: 'pending',
        label: 'Pending',
        transitions: [
          { action: 'Accept', to: 'done', afterMs: 1200 },
          { action: 'Fail', to: 'failed' },
          { action: 'Request confirmation from ' + 'regional'.repeat(30), to: 'failed' },
        ],
      },
      { id: 'failed', label: 'Failed', transitions: [{ action: 'Retry', to: 'pending' }] },
    ]
    writeFileSync(
      inventory,
      JSON.stringify(states.map((state) => ({ ...state, area: 'main', description: state.label }))),
    )
    execFileSync(
      process.execPath,
      [resolve('cli.mjs'), 'init', dir, '--stack', 'vanilla', '--states', inventory],
      { cwd: project },
    )
    writeFileSync(
      join(dir, 'after/frame.html'),
      `<!doctype html>
      <h1></h1><input aria-label="Name"><button>Submit order</button>
      <script>
      document.documentElement.dataset.liveStates='true'
      document.body.style.minHeight='200vh'
      window.addEventListener('prototype:render-state',event=>document.querySelector('h1').textContent=event.detail)
      document.querySelector('h1').textContent=new URLSearchParams(location.search).get('state')
      document.querySelector('button').onclick=()=>parent.postMessage({type:'prototype:select-state',id:'pending'},location.origin)
      </script>`,
    )
    const server = await start(project)
    context.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } })
    page.setDefaultTimeout(4800)
    await page.goto('http://127.0.0.1:' + server.address().port + '/?flow=order&state=done')
    const press = async (name) => page.getByRole('button', { name, exact: true }).click()
    const snapshot = () => page.evaluate(() => window.flowSnapshot())
    const camera = () => page.locator('.react-flow__viewport').evaluate((element) => element.style.transform)
    await page.getByRole('button', { name: 'Run flow' }).waitFor()
    await page.setViewportSize({ width: 1240, height: 760 })
    for (const state of states) {
      await page
        .frameLocator('iframe[title="' + state.label + ' preview"]')
        .frameLocator('iframe')
        .locator('h1')
        .filter({ hasText: state.id })
        .waitFor()
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'Focus current state' }).click()
    const original = await camera()
    await press('Run flow')
    const dialog = page.getByRole('dialog', { name: 'Run flow' })
    await dialog.waitFor()
    const live = dialog.frameLocator('iframe').frameLocator('iframe')
    await live.getByRole('heading', { name: 'idle' }).waitFor()
    assert.equal((await snapshot()).state, 'idle')
    await page.waitForTimeout(2350)
    assert.equal((await snapshot()).state, 'idle')
    await press('Play flow')
    await page.waitForFunction(() => window.flowSnapshot().state === 'pending')
    await live.getByRole('heading', { name: 'pending' }).waitFor()
    await press('Pause flow')
    await press('Flow history')
    assert.match(await dialog.getByRole('navigation').textContent(), /Submit/)
    await page.keyboard.press('Escape')
    assert.equal(await camera(), original)
    await press('Actions')
    const menu = dialog.locator('#run-options')
    assert.equal(await menu.evaluate((element) => element.scrollWidth <= element.clientWidth), true)
    await press('Follow Fail to Failed')
    await press('Actions')
    await press('Follow Retry to Pending')
    await press('Flow history')
    await dialog.getByRole('navigation').waitFor()
    await page.keyboard.press('Escape')
    await live.getByRole('heading', { name: 'done' }).waitFor()
    const result = await snapshot()
    assert.equal(result.status, 'End of flow')
    assert.deepEqual(
      result.path.map((step) => step.action),
      ['Submit', 'Fail', 'Retry', 'Accept'],
    )
    await press('Back one step')
    assert.equal((await snapshot()).state, 'pending')
    await press('Restart flow')
    await press('Next result: Complete')
    await press('Use Failed for Fail')
    await live.getByRole('textbox').fill('Taylor')
    await press('Full screen')
    await live.getByRole('button', { name: 'Submit order' }).click()
    await live.getByRole('heading', { name: 'pending' }).waitFor()
    await live.getByRole('heading', { name: 'failed' }).waitFor()
    await press('Exit full screen')
    await page.getByRole('button', { name: 'Next result: Complete' }).waitFor()
    await live.getByRole('button', { name: 'Submit order' }).click()
    await live.getByRole('heading', { name: 'done' }).waitFor()
    assert.deepEqual(
      (await snapshot()).path.map((step) => step.action),
      ['Submit', 'Fail', 'Retry', 'Accept'],
    )
    await press('Restart flow')
    await live.getByRole('textbox').fill('Sam')
    await page.waitForFunction(() => window.flowSnapshot().status === 'Paused')
    const field = await live.getByRole('textbox').elementHandle()
    await press('Full screen')
    await page.setViewportSize({ width: 667, height: 320 })
    assert.deepEqual(
      await field.evaluate((el) => [
        el.ownerDocument.defaultView.innerWidth,
        el.ownerDocument.defaultView.innerHeight,
      ]),
      [667, 320],
    )
    await field.press('Escape')
    await page.getByLabel('Full screen', { exact: true }).waitFor()
    await page.setViewportSize({ width: 390, height: 844 })
    await live.getByRole('button', { name: 'Submit order' }).click()
    await live.getByRole('heading', { name: 'pending' }).waitFor()
    await field.evaluate((el) => el.ownerDocument.defaultView.scrollTo(0, 90))
    await live.getByRole('heading', { name: 'done' }).waitFor()
    assert.deepEqual(
      await field.evaluate((el) => [el.isConnected, el.value, el.ownerDocument.defaultView.scrollY]),
      [true, 'Sam', 90],
    )
    await press('Back one step')
    await press('Back one step')
    await dialog.getByRole('button', { name: 'Expand preview' }).click()
    await page.waitForFunction(() => window.reviewSnapshot?.().state === 'idle')
    assert.equal(await page.evaluate(() => typeof window.flowSnapshot), 'undefined')
    await page
      .locator('dialog')
      .getByLabel(/Switch to (light|dark) mode/)
      .click()
    await press('Back to flow')
    assert.equal(await field.evaluate((el) => el.isConnected && el.value), 'Sam')
    await dialog.getByRole('button', { name: 'Expand preview' }).click()
    await press('Follow Submit')
    await press('Back to flow')
    await live.getByRole('heading', { name: 'pending' }).waitFor()
    assert.equal((await snapshot()).state, 'pending')
    await press('Stop flow')
    await page.getByLabel('Run flow').waitFor()
    assert.equal(new URL(page.url()).searchParams.get('state'), 'pending')
    await press('Run flow')
    await live.getByRole('textbox').press('Escape')
    await dialog.waitFor({ state: 'hidden' })
  },
)

test(
  'Mark reviewed offers the next state that still needs a review and wraps past reviewed ones',
  { timeout: 20000 },
  async (context) => {
    const project = mkdtempSync(join(tmpdir(), 'review-loop-'))
    const dir = dirFor(project, 'signup')
    const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
    context.after(async () => {
      await browser.close()
      rmSync(project, { recursive: true, force: true })
    })
    const inventory = join(project, 'states.json')
    writeFileSync(
      inventory,
      JSON.stringify(
        ['Form', 'Sending', 'Welcome'].map((label, index, labels) => ({
          id: label.toLowerCase(),
          area: 'main',
          label,
          description: label,
          transitions: labels[index + 1] ? [{ action: 'Go', to: labels[index + 1].toLowerCase() }] : [],
        })),
      ),
    )
    execFileSync(
      process.execPath,
      [resolve('cli.mjs'), 'init', dir, '--stack', 'vanilla', '--states', inventory],
      { cwd: project },
    )
    const server = await start(project)
    context.after(() => server.close())
    if (!server.listening) await once(server, 'listening')
    const page = await browser.newPage()
    page.setDefaultTimeout(4000)
    const origin = 'http://127.0.0.1:' + server.address().port
    await page.goto(origin + '/?flow=signup&state=sending&view=after')
    const button = (name) => page.locator('dialog').getByRole('button', { name, exact: true })
    const active = (id) => page.waitForFunction((id) => window.reviewSnapshot?.().state === id, id)
    await active('sending')
    assert.equal(await button('Next: Welcome').count(), 0)
    await button('Mark reviewed').click()
    await button('Next: Welcome').click()
    await active('welcome')
    await button('Mark reviewed').click()
    await button('Next: Form').click()
    await active('form')
    await button('Mark reviewed').click()
    await button('Reviewed, mark as unreviewed').waitFor()
    assert.equal(
      await page
        .locator('dialog')
        .getByRole('button', { name: /^Next: / })
        .count(),
      0,
    )
    assert.equal(
      await page
        .locator('dialog')
        .getByRole('progressbar', { name: 'Review progress' })
        .getAttribute('aria-valuenow'),
      '3',
    )
    await page.goto(origin)
    await page.getByText('Every state is reviewed').waitFor()
    await page.getByRole('link', { name: 'Open journey Signup' }).waitFor()

    const saved = join(dir, '.review-feedback.json')
    const feedback = JSON.parse(readFileSync(saved, 'utf8'))
    writeFileSync(saved, JSON.stringify({ ...feedback, reviewed: ['form', 'sending', 'deleted'] }))
    await page.goto(origin)
    await page.getByText('1 of 3 states left to review').waitFor()
    await page.goto(origin + '/?flow=signup')
    await page.getByText('2 of 3 reviewed').waitFor()
  },
)
