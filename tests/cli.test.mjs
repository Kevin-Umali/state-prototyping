import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { execFileSync, spawnSync, spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { saveFeedback } from '../dist/src/feedback.mjs'

const CLI = fileURLToPath(new URL('../cli.mjs', import.meta.url))
test('the library isolates invalid flows and preserves feedback across CLI sessions', (context) => {
  const project = mkdtempSync(join(tmpdir(), 'journeys-'))
  context.after(() => rmSync(project, { recursive: true, force: true }))
  const run = (...args) =>
    JSON.parse(execFileSync(process.execPath, [CLI, ...args], { cwd: project, encoding: 'utf8' }))
  const flow = join(project, '.state-prototype/billing/card')
  const other = join(project, '.state-prototype/other')
  run('init', flow, '--stack', 'vanilla', '--before-only')
  run('init', other, '--stack', 'react', '--no-comparison')
  writeFileSync(
    join(other, 'states.js'),
    "export const areas=[{id:'main',label:'Main'}], states=[{id:'edit',area:'main',label:'Edit',transitions:[{action:'Save',to:'missing'}]}]",
  )
  const catalog = run('list')
  const card = catalog.find((item) => item.key === 'billing/card')
  assert.equal(card.folder, 'billing')
  assert.equal(card.beforeOnly, true)
  assert.match(catalog.find((item) => item.key === 'other').error, /existing state/)
  writeFileSync(
    join(other, 'states.js'),
    "export const entry='absent',areas=[{id:'main',label:'Main'},{id:'main',label:'Other'}],states=[{id:'edit',area:'main',label:'Edit',description:'Form'}]",
  )
  rmSync(join(other, 'after/frame.html'))
  const check = spawnSync(process.execPath, [CLI, 'validate', other], { encoding: 'utf8' })
  assert.equal(check.status, 2)
  const invalid = run('list').find((item) => item.key === 'other')
  for (const problem of [/unique area IDs/, /unknown entry state absent/, /Missing after\/frame.html/]) {
    assert.match(check.stdout, problem)
    assert.match(invalid.error, problem)
  }
  const draft = { ...card.feedback, notes: { [card.entry]: 'Check the label' }, reviewed: [card.entry] }
  saveFeedback(flow, draft, card.states)
  assert.throws(() => saveFeedback(flow, card.feedback, card.states), /another tab/)
  const saved = run('feedback', flow)
  assert.deepEqual(saved.notes, draft.notes)
  assert.deepEqual(saved.reviewed, draft.reviewed)
  assert.throws(
    () => saveFeedback(flow, { ...saved, reviewed: ['missing'] }, card.states),
    /Invalid feedback/,
  )
})

test('validation and discovery report malformed registry fields without crashing', (context) => {
  const project = mkdtempSync(join(tmpdir(), 'invalid-fields-'))
  context.after(() => rmSync(project, { recursive: true, force: true }))
  const dir = join(project, '.state-prototype', 'checkout')
  execFileSync(process.execPath, [CLI, 'init', dir, '--stack', 'vanilla'], { cwd: project })
  const area = { id: 'main', label: 'Main' }
  const state = { id: 'draft', area: 'main', label: 'Draft', description: 'Form' }
  for (const [areas, states, field] of [
    [[area], [{ ...state, label: 42 }], 'states[0].label'],
    [[{ id: 'main' }], [state], 'areas[0].label'],
    [[area], [null], 'states[0]'],
    [[null], [state], 'areas[0]'],
    [[area], [{ ...state, owner: {} }], 'states[0].owner'],
    [[area], {}, 'states array'],
  ]) {
    writeFileSync(
      join(dir, 'states.js'),
      `export const areas=${JSON.stringify(areas)}, states=${JSON.stringify(states)}`,
    )
    const validation = spawnSync(process.execPath, [CLI, 'validate', dir], { encoding: 'utf8' })
    assert.equal(validation.status, 2, validation.stderr)
    const report = JSON.parse(validation.stdout)
    assert.equal(report.ok, false)
    const problem = report.errors.find((message) => message.includes(field))
    assert.ok(problem, validation.stdout)
    const [item] = JSON.parse(execFileSync(process.execPath, [CLI, 'list', project, '--json']))
    assert.ok(item.error.includes(problem), item.error)
  }
})

test(
  'dev prints a usable link to an existing state and rejects an unknown state',
  { timeout: 10000 },
  async (context) => {
    const project = mkdtempSync(join(tmpdir(), 'review-link-'))
    context.after(() => rmSync(project, { recursive: true, force: true }))
    const key = 'billing/card'
    const flow = join(project, '.state-prototype', key)
    execFileSync(process.execPath, [CLI, 'init', flow, '--stack', 'vanilla'], { cwd: project })
    const [card] = JSON.parse(
      execFileSync(process.execPath, [CLI, 'list', project, '--json'], { encoding: 'utf8' }),
    )
    const args = [CLI, 'dev', project, '--json', '--flow', key, '--state']
    const invalid = spawnSync(process.execPath, [...args, 'missing-state'], {
      encoding: 'utf8',
      timeout: 2500,
    })
    assert.equal(invalid.status, 1)
    assert.match(invalid.stderr, /Unknown state/)
    const id = card.states.at(-1).id
    const child = spawn(process.execPath, [...args, id])
    const closed = once(child, 'close')
    try {
      const [line] = await once(child.stdout, 'data')
      const ready = JSON.parse(line.toString())
      const url = new URL(ready.url)
      assert.equal(ready.event, 'ready')
      assert.equal(url.searchParams.get('state'), id)
      assert.equal(url.searchParams.get('flow'), key)
      const page = await fetch(url)
      assert.equal(page.status, 200)
      const data = (await page.text()).match(/id="catalog">([^<]+)<\/script>/)
      const [entry] = JSON.parse(data[1]).catalog
      const stage = await fetch(new URL('stage.html', entry.base))
      assert.equal(stage.status, 200)
      assert.match(await stage.text(), /data-side="stage"/)
    } finally {
      child.kill()
      await closed
    }
  },
)

test('imported command functions can initialize two journeys without changing process arguments', async (context) => {
  const project = mkdtempSync(join(tmpdir(), 'command-api-'))
  context.after(() => rmSync(project, { recursive: true, force: true }))
  const argumentsBefore = [...process.argv]
  const output = context.mock.method(console, 'log', () => {})
  const { runCommand } = await import('../dist/scripts/init-prototype.mjs')
  assert.equal(output.mock.calls.length, 0)
  for (const key of ['billing/card', 'billing/invoices']) {
    const directory = join(project, '.state-prototype', key)
    await runCommand([directory, '--stack', 'vanilla', '--project', project])
    const report = JSON.parse(output.mock.calls.at(-1).arguments[0])
    assert.equal(report.target, directory)
    assert.ok(report.created.includes('states.js'))
  }
  assert.deepEqual(process.argv, argumentsBefore)
})
