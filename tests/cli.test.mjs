import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { execFileSync, spawnSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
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

const metadataFixture = (context) => {
  const project = mkdtempSync(join(tmpdir(), 'invalid-metadata-'))
  context.after(() => rmSync(project, { recursive: true, force: true }))
  const directory = join(project, '.state-prototype', 'checkout')
  execFileSync(process.execPath, [CLI, 'init', directory, '--stack', 'vanilla'], { cwd: project })
  writeFileSync(
    join(directory, 'states.js'),
    "export const areas = [{id:'main',label:'Main'}], states = [{id:'draft',area:'main',label:'Draft',description:'Form'}]",
  )
  const validate = (expectedStatus = 2, fields = []) => {
    const result = spawnSync(process.execPath, [CLI, 'validate', directory], { encoding: 'utf8' })
    assert.equal(result.status, expectedStatus, result.stderr || result.stdout)
    assert.equal(result.stderr, '')
    const report = JSON.parse(result.stdout)
    assert.equal(report.ok, expectedStatus === 0)
    assert.ok(Object.values(report.counts).every(Number.isInteger), result.stdout)
    assert.ok(Array.isArray(report.staleMirrors), result.stdout)
    for (const field of fields)
      assert.ok(
        report.errors.some((message) => message.includes(field)),
        result.stdout,
      )
    return report
  }
  return { project, directory, validate }
}

test('validate reports malformed notes containers, entries and property types as JSON problems', (context) => {
  const { directory, validate } = metadataFixture(context)
  for (const [source, fields] of [
    ['export const notes = null', ['notes.js: notes must be an object']],
    ['export const notes = []', ['notes.js: notes must be an object']],
    ['export const notes = "bad"', ['notes.js: notes must be an object']],
    ['export const reasons = null', ['notes.js: reasons must be an array']],
    ['export const reasons = {}', ['notes.js: reasons must be an array']],
    [
      'export const notes = new Map(), reasons = [new Date()]',
      ['notes.js: notes must be an object', 'reasons[0] must be an object'],
    ],
    [
      'export const notes = {lockedAreas: {}, shared: "line", areas: [], states: null}',
      ['notes.lockedAreas', 'notes.shared', 'notes.areas', 'notes.states'],
    ],
    [
      `export const notes = {
        lockedAreas: [null, 'missing-area'], shared: [false, null],
        areas: {main: 'line', 'missing-area': ['line']},
        states: {draft: [42], 'missing-state': ['line']}
      };
      export const reasons = [null, [], 42,
        {selector: 42, why: [], props: 'color'},
        {selector: ' ', why: ' ', props: [null, 42]}]`,
      [
        'notes.lockedAreas[0]',
        'lockedAreas has unknown area "missing-area"',
        'notes.shared[0]',
        'notes.shared[1]',
        'notes.areas["main"]',
        'notes.areas has unknown area "missing-area"',
        'notes.states["draft"][0]',
        'notes.states has unknown state "missing-state"',
        'reasons[0] must be an object',
        'reasons[1] must be an object',
        'reasons[2] must be an object',
        'reasons[3].selector',
        'reasons[3].why',
        'reasons[3].props',
        'reasons[4].selector',
        'reasons[4].why',
        'reasons[4].props[0]',
        'reasons[4].props[1]',
      ],
    ],
  ]) {
    writeFileSync(join(directory, 'notes.js'), source)
    validate(2, fields)
  }
})

test('validate reports malformed spec containers, entries and property types without crashing', (context) => {
  const { directory, validate } = metadataFixture(context)
  const value = { area: 'main', selector: '.card', expected: { color: '#fff' } }
  for (const [source, fields] of [
    [
      'export const values = null, differences = {}, moves = "bad"',
      ['values must be an array', 'differences must be an array', 'moves must be an array'],
    ],
    [
      'export const values = [null, 42, [], "bad"], differences = [null, false, []], moves = [null, 42, []]',
      [
        'values[0]',
        'values[1]',
        'values[2]',
        'values[3]',
        'differences[0]',
        'differences[1]',
        'differences[2]',
        'moves[0]',
        'moves[1]',
        'moves[2]',
      ],
    ],
    [
      `export const values = [{area: 42, selector: [], expected: 42, states: 'draft', themes: {}}];
      export const differences = [{selector: false, why: [], props: 'color'}];
      export const moves = [{from: 42, to: {}, kind: false, base: [], hook: 42}]`,
      [
        'values[0].area',
        'values[0].selector',
        'values[0].expected',
        'values[0].states',
        'values[0].themes',
        'differences[0].selector',
        'differences[0].why',
        'differences[0].props',
        'moves[0].from',
        'moves[0].to',
        'moves[0].kind',
        'moves[0].base',
        'moves[0].hook',
      ],
    ],
    [
      `export const values = ${JSON.stringify(
        [null, [], 'color', {}, { color: null }, { color: false }].map((expected) => ({
          ...value,
          expected,
        })),
      )}`,
      Array.from({ length: 6 }, (_, index) => `values[${index}].expected`),
    ],
    [
      `export const values = [{area: 'missing-area', selector: ' ',
        expected: {'': 'red', width: NaN, height: Infinity, color: ' '},
        states: [null, 42, 'missing-state'], themes: ['sepia']}];
      export const differences = [{selector: ' ', why: ' ', props: [null, 42]}]`,
      [
        'unknown area "missing-area"',
        'values[0].selector',
        'expected needs non-empty CSS property',
        'expected["width"]',
        'expected["height"]',
        'expected["color"]',
        'states[0]',
        'states[1]',
        'unknown state "missing-state"',
        'values[0].themes',
        'differences[0].selector',
        'differences[0].why',
        'differences[0].props[0]',
        'differences[0].props[1]',
      ],
    ],
    [
      'export const values = [,], differences = [,], moves = [,]',
      ['values[0] must be an object', 'differences[0] must be an object', 'moves[0] must be an object'],
    ],
    [
      `export const values = [{area:'main',selector:'.card',expected:{color:'red'},states:[,],themes:[,]}]`,
      ['values[0].states[0]', 'values[0].themes[0]'],
    ],
  ]) {
    writeFileSync(join(directory, 'spec.js'), source)
    validate(2, fields)
  }
})

test('validate rejects invalid roots and move paths before reading or hashing them', (context) => {
  const { project, directory, validate } = metadataFixture(context)
  mkdirSync(join(directory, 'mirror/src'), { recursive: true })
  mkdirSync(join(project, 'src'))
  writeFileSync(join(directory, 'mirror/src/card.js'), 'export const card = true')
  writeFileSync(join(project, 'source.js'), 'export const card = true')
  for (const root of [null, 42, [], '', 'bad\0path', '../../absent', '../../source.js']) {
    writeFileSync(join(directory, 'spec.js'), `export const projectRoot = ${JSON.stringify(root)}`)
    validate(2, ['spec.js: projectRoot'])
  }
  const move = { from: 'mirror/src/card.js', to: 'src/new.js', kind: 'view' }
  writeFileSync(
    join(directory, 'spec.js'),
    `export const moves = ${JSON.stringify([move, { ...move, to: 'src/./new.js' }])}`,
  )
  validate(2, ['two moves target'])
  const invalidPaths = [
    ['from', 'mirror/src'],
    ['from', 'mirror/missing.js'],
    ['from', 'mirror/../../source.js'],
    ['from', join(project, 'source.js')],
    ['from', 'mirror/bad\0path'],
    ['to', '../outside.js'],
    ['to', join(project, 'src/new.js')],
    ['to', '.state-prototype/checkout/new.js'],
    ['to', '.state-prototype/checkout'],
    ['to', 'src'],
    ['to', 'source.js/child.js'],
    ['to', 'bad\0path'],
  ]
  writeFileSync(
    join(directory, 'spec.js'),
    `export const moves = ${JSON.stringify(invalidPaths.map(([field, path]) => ({ ...move, [field]: path })))}`,
  )
  validate(
    2,
    invalidPaths.map(([field], index) => `moves[${index}].${field}`),
  )

  const outside = mkdtempSync(join(tmpdir(), 'outside-metadata-'))
  context.after(() => rmSync(outside, { recursive: true, force: true }))
  writeFileSync(join(outside, 'card.js'), 'export const outside = true')
  symlinkSync(join(outside, 'card.js'), join(directory, 'mirror/src/escaped.js'))
  symlinkSync(outside, join(project, 'linked'))
  writeFileSync(
    join(directory, 'spec.js'),
    `export const moves = ${JSON.stringify([
      { ...move, from: 'mirror/src/escaped.js' },
      { ...move, to: 'linked/new.js' },
    ])}`,
  )
  validate(2, ['moves[0].from', 'moves[1].to'])
})

test('validate accepts optional metadata and keeps valid notes, measurements and mirror diagnostics', (context) => {
  const { project, directory, validate } = metadataFixture(context)
  writeFileSync(join(directory, 'notes.js'), 'export {}')
  writeFileSync(join(directory, 'spec.js'), 'export {}')
  validate(0)
  mkdirSync(join(directory, 'mirror/src'), { recursive: true })
  mkdirSync(join(project, 'src'))
  const source = 'export const card = true'
  const base = `sha256-${createHash('sha256').update(source).digest('hex').slice(0, 16)}`
  writeFileSync(join(directory, 'mirror/src/card.js'), source)
  writeFileSync(join(project, 'src/card.js'), source)
  writeFileSync(
    join(directory, 'notes.js'),
    `export const notes = {shared:['Clearer hierarchy'], areas:{main:['More readable']}, states:{draft:['Better contrast']}};
    export const reasons = [{selector:'.card', why:'Clearer focus', props:['color']}]`,
  )
  writeFileSync(
    join(directory, 'spec.js'),
    `export const values = [{area:'main', selector:'.card', expected:{color:'#fff', opacity:0}, states:['draft'], themes:['light']}];
    export const differences = [{selector:'.card', why:'Preserve focus', props:['color']}];
    export const moves = [{from:'mirror/src/card.js', to:'src/card.js', kind:'container', hook:'useCard', base:'${base}'}]`,
  )
  const report = validate(0)
  assert.equal(report.counts.reasons, 1)
  assert.equal(report.counts.values, 1)
  assert.equal(report.counts.differences, 1)
  assert.equal(report.counts.moves, 1)
  assert.equal(report.counts.mirrorFiles, 1)
  assert.deepEqual(report.staleMirrors, [])
  writeFileSync(join(project, 'src/card.js'), 'export const card = false')
  const stale = validate(0)
  assert.deepEqual(stale.staleMirrors, ['src/card.js'])
  assert.ok(stale.warnings.some((message) => message.includes('changed since it was mirrored')))
  writeFileSync(join(directory, 'mirror/src/card.js'), 'const override = "!important"')
  validate(2, ['mirror/src/card.js:1: override CSS'])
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
