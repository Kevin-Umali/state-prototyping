import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const SCRIPT = fileURLToPath(new URL('../tooling/release.mjs', import.meta.url))
const setup = (context, changelog) => {
  const root = mkdtempSync(join(tmpdir(), 'release-'))
  context.after(() => rmSync(root, { recursive: true, force: true }))
  const cwd = join(root, 'repo')
  const bin = join(root, 'bin')
  mkdirSync(cwd)
  mkdirSync(bin)
  writeFileSync(join(bin, 'gh'), '#!/bin/sh\nprintf "%s\\n" "$@"\n')
  chmodSync(join(bin, 'gh'), 0o755)
  const env = { ...process.env, PATH: bin + delimiter + process.env.PATH }
  for (const role of ['AUTHOR', 'COMMITTER']) {
    env[`GIT_${role}_NAME`] = 'Test'
    env[`GIT_${role}_EMAIL`] = 'test@example.com'
  }
  const git = (...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim()
  writeFileSync(join(cwd, 'package.json'), '{\n  "version": "0.2.1"\n}\n')
  writeFileSync(join(cwd, 'README.md'), 'Install v0.2.1 from cli-0.2.1.tgz.\n')
  writeFileSync(join(cwd, 'CHANGELOG.md'), changelog)
  execFileSync('git', ['init', '--quiet', '--bare', join(root, 'origin.git')])
  git('init', '--quiet', '--initial-branch', 'main')
  git('remote', 'add', 'origin', join(root, 'origin.git'))
  git('add', '.')
  git('commit', '--quiet', '--message', 'start')
  git('push', '--quiet', '--set-upstream', 'origin', 'main')
  const release = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd, env, encoding: 'utf8' })
  return { git, release, read: (file) => readFileSync(join(cwd, file), 'utf8') }
}
const NOTES = '# Changelog\n\n## Unreleased\n\n- Added search.\n\n## 0.2.1\n\n- Fixed drafts.\n'

test('a release moves the unreleased notes to the next version on a pushed branch', (context) => {
  const { git, release, read } = setup(context, NOTES)
  const result = release('minor')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /Release v0\.3\.0\n[^]*- Added search\.\n$/)
  assert.doesNotMatch(result.stdout, /Fixed drafts/)
  assert.equal(JSON.parse(read('package.json')).version, '0.3.0')
  assert.equal(read('README.md'), 'Install v0.3.0 from cli-0.3.0.tgz.\n')
  assert.equal(read('CHANGELOG.md'), NOTES.replace('Unreleased', '0.3.0'))
  assert.equal(git('rev-parse', 'origin/release/v0.3.0'), git('rev-parse', 'HEAD'))
  assert.equal(git('rev-parse', 'origin/main'), git('rev-parse', 'HEAD~1'))
  assert.match(
    release('notes').stdout,
    /v0\.3\.0\/kevin-umali-state-prototyping-0\.3\.0\.tgz[^]*Added search/,
  )
})

test('a release stops before creating a branch when there is nothing to publish', (context) => {
  const { git, release } = setup(context, NOTES.replace('- Added search.\n\n', ''))
  const result = release('patch')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Nothing to release/)
  assert.equal(git('branch', '--format', '%(refname:short)'), 'main')
  assert.equal(release('next').status, 1)
})
