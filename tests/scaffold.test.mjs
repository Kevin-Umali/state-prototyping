import assert from 'node:assert/strict'
import { servePrototype } from '../dist/scripts/lib/serve-prototype.mjs'
import { test } from 'node:test'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawnSync } from 'node:child_process'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const run = (script, args) =>
  spawnSync(process.execPath, [join(ROOT, 'dist', 'scripts', script), ...args], { encoding: 'utf8' })
const INVENTORY = [
  {
    id: 'ready',
    area: 'main',
    label: 'Ready',
    description: 'Form',
    kind: 'form',
    transitions: [
      { action: 'Save', to: 'saved', afterMs: 1300 },
      { action: 'Retry', to: 'ready' },
    ],
  },
  { id: 'saved', area: 'main', label: 'Saved', description: 'Complete', transitions: [] },
]
const fixture = (context) => {
  const project = mkdtempSync(join(tmpdir(), 'state-scaffold-'))
  context.after(() => rmSync(project, { recursive: true, force: true }))
  writeFileSync(join(project, 'package.json'), '{"type":"commonjs"}')
  const inventory = join(project, 'inventory.json')
  writeFileSync(inventory, JSON.stringify(INVENTORY))
  return { project, inventory }
}

for (const stack of ['vanilla', 'react']) {
  for (const mode of ['both', 'before', 'after']) {
    test(`${stack}: ${mode} scaffolds a working ESM inventory and shared measurement engine`, async (context) => {
      const { project, inventory } = fixture(context)
      const target = join(project, 'prototype')
      const flags = mode === 'before' ? ['--before-only'] : mode === 'after' ? ['--no-comparison'] : []
      const result = run('init-prototype.mjs', [
        target,
        '--stack',
        stack,
        '--states',
        inventory,
        '--project',
        project,
        ...flags,
      ])
      assert.equal(result.status, 0, result.stderr)
      assert.equal(JSON.parse(readFileSync(join(target, 'package.json'))).type, 'module')
      assert.equal(existsSync(join(target, 'before/frame.html')), mode !== 'after')
      assert.equal(existsSync(join(target, 'after/frame.html')), mode !== 'before')
      assert.equal(existsSync(join(target, 'mirror')), mode !== 'before')
      const server = await servePrototype(project, target)
      context.after(() => server.close())
      for (const asset of ['measure.html', 'core/diff.js', 'core/spec-check.js']) {
        const response = await fetch(new URL(asset, server.url))
        assert.equal(response.status, 200)
        assert.ok((await response.text()).length > 0)
      }
      assert.equal(existsSync(join(target, 'shell/ReviewShell.tsx')), false)
      assert.equal(
        existsSync(join(target, mode === 'before' ? 'before/frame.tsx' : 'after/frame.tsx')),
        stack === 'react',
      )
      const load = (file) => import(pathToFileURL(join(target, file)).href)
      const { states } = await load('states.js')
      assert.deepEqual(states[0].transitions, INVENTORY[0].transitions)
      assert.equal(states[0].kind, 'form')
      const constants = await load('core/constants.js')
      assert.equal(constants.BEFORE_ONLY, mode === 'before')
      assert.equal(constants.CHANGES_ACTIVE, mode === 'both')
      const checked = run('check-prototype.mjs', [target])
      if (stack === 'react') {
        // This fixture intentionally has no Vite dependency. A static server cannot run TSX.
        assert.match(JSON.parse(result.stdout).next[0], /Vite/)
        assert.equal(checked.status, 2)
        assert.match(checked.stdout, /Vite adapter/)
      } else assert.equal(checked.status, 0, checked.stdout + checked.stderr)
      assert.equal(
        JSON.parse(checked.stdout).warnings.some((warning) => warning.includes('/frame.html not found')),
        false,
      )
      if (mode === 'before') {
        for (const measureMode of ['values', 'parity']) {
          const cliMeasure = run('measure-prototype.mjs', [target, '--mode', measureMode])
          assert.equal(cliMeasure.status, 2)
          assert.match(cliMeasure.stderr, /Before-only/)
        }
      }
    })
  }
}

test('invalid transition labels and targets fail before initialization and in check', (context) => {
  const { project, inventory } = fixture(context)
  const target = join(project, 'prototype')
  writeFileSync(
    inventory,
    JSON.stringify([
      {
        ...INVENTORY[0],
        owner: 42,
        transitions: [
          { action: ' ', to: 'missing', afterMs: -1 },
          { action: 'Repeat', to: 'ready', afterMs: 200 },
        ],
      },
    ]),
  )
  const invalid = run('init-prototype.mjs', [
    target,
    '--stack',
    'vanilla',
    '--states',
    inventory,
    '--project',
    project,
  ])
  assert.equal(invalid.status, 2)
  assert.match(invalid.stderr, /owner/)
  assert.match(invalid.stderr, /afterMs/)
  assert.match(invalid.stderr, /only one timed outcome/)
  assert.match(invalid.stderr, /action/)
  assert.match(invalid.stderr, /existing state/)
  assert.equal(existsSync(target), false)
  const valid = run('init-prototype.mjs', [target, '--stack', 'vanilla', '--project', project])
  assert.equal(valid.status, 0, valid.stderr)
  writeFileSync(
    join(target, 'states.js'),
    'export const areas=[{id:"main",label:"Main"}]; export const states=[{id:"ready",area:"main",label:"Ready",description:"Form",transitions:[{action:"",to:"missing"}]}];',
  )
  const checked = run('check-prototype.mjs', [target])
  assert.equal(checked.status, 2)
  assert.equal(JSON.parse(checked.stdout).errors.filter((error) => error.includes('transitions')).length, 2)
})

test('incompatible preview flags leave the target untouched', (context) => {
  const { project } = fixture(context)
  const target = join(project, 'prototype')
  const result = run('init-prototype.mjs', [target, '--stack', 'vanilla', '--before-only', '--no-comparison'])
  assert.equal(result.status, 2)
  assert.equal(existsSync(target), false)
})

test('locked prototype is unchanged even with force', (context) => {
  const { project } = fixture(context)
  const target = join(project, 'prototype')
  assert.equal(run('init-prototype.mjs', [target, '--stack', 'vanilla', '--project', project]).status, 0)
  const path = join(target, 'states.js')
  const original = readFileSync(path, 'utf8')
  writeFileSync(
    join(target, '.prototype-locks.json'),
    JSON.stringify({ version: 1, locks: { main: { files: {} } }, released: [] }),
  )
  const result = run('init-prototype.mjs', [target, '--stack', 'react', '--force', '--before-only'])
  assert.equal(result.status, 3)
  assert.match(result.stderr, /locked areas/)
  assert.equal(readFileSync(path, 'utf8'), original)
  assert.equal(existsSync(join(target, 'before/frame.tsx')), false)
})
