import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  setLock,
  readLocks,
  checkLocks,
  assertFilesUnlocked,
  verifyAndLock,
} from '../dist/scripts/lib/locks.mjs'
const fixture = (context) => {
  const root = mkdtempSync(join(tmpdir(), 'prototype-lock-'))
  context.after(() => rmSync(root, { recursive: true, force: true }))
  writeFileSync(join(root, 'package.json'), '{"type":"module"}')
  const directory = join(root, 'prototype')
  mkdirSync(directory)
  writeFileSync(
    join(directory, 'spec.js'),
    "export const projectRoot = '..'; export const moves = [{ from: 'mirror.js', to: 'production.js', kind: 'shared' }];",
  )
  writeFileSync(join(directory, 'states.js'), "export const states = [{id:'first',area:'panel'}];")
  writeFileSync(join(directory, 'notes.js'), 'export const notes = {lockedAreas:[]};')
  writeFileSync(join(directory, 'mirror.js'), "import './dependency.js';")
  writeFileSync(join(directory, 'dependency.js'), 'export const value = 1;')
  writeFileSync(join(root, 'production.js'), 'export const value = 1;')
  return { root, directory }
}
test('whole prototype lock detects production changes, additions and deletion; explicit unlock releases it', async (context) => {
  const { root, directory } = fixture(context)
  await setLock(directory, 'panel', true)
  assert.deepEqual(readLocks(directory), ['panel'])
  assert.deepEqual(checkLocks(directory), [])
  writeFileSync(join(directory, '.review-feedback.json'), '{}')
  assert.deepEqual(checkLocks(directory), [])
  writeFileSync(join(root, 'production.js'), 'changed')
  assert.match(checkLocks(directory).join('\n'), /production.js/)
  writeFileSync(join(directory, 'new.js'), 'new')
  rmSync(join(directory, 'dependency.js'))
  assert.match(checkLocks(directory).join('\n'), /gained file/)
  assert.match(checkLocks(directory).join('\n'), /dependency.js/)
  await assert.rejects(setLock(directory, 'panel', true), /already locked/)
  await setLock(directory, 'panel', false)
  assert.deepEqual(checkLocks(directory), [])
})
test('scoped locks protect shared dependencies and guard mirror writes while allowing unrelated files', async (context) => {
  const { directory } = fixture(context)
  await setLock(directory, 'panel', true, { files: ['mirror.js'] })
  writeFileSync(join(directory, 'other.js'), 'unrelated')
  assert.deepEqual(checkLocks(directory), [])
  assert.throws(() => assertFilesUnlocked(directory, [join(directory, 'mirror.js')]), /locked/)
  assert.doesNotThrow(() => assertFilesUnlocked(directory, [join(directory, 'other.js')]))
  writeFileSync(join(directory, 'dependency.js'), 'changed')
  assert.match(checkLocks(directory).join('\n'), /dependency.js/)
})
test('legacy locks require explicit unlock and Before-only freeze can be created without a measurement', async (context) => {
  const { directory } = fixture(context)
  writeFileSync(join(directory, 'notes.js'), "export const notes = {lockedAreas:['panel']};")
  assert.deepEqual(readLocks(directory), ['panel'])
  assert.match(checkLocks(directory).join('\n'), /legacy lock/)
  await assert.rejects(setLock(directory, 'panel', true), /already locked/)
  await setLock(directory, 'panel', false)
  assert.deepEqual(readLocks(directory), [])
  mkdirSync(join(directory, 'core'))
  writeFileSync(join(directory, 'core/constants.js'), 'export const BEFORE_ONLY = true;')
  await verifyAndLock(directory, 'panel')
  assert.deepEqual(checkLocks(directory), [])
})
