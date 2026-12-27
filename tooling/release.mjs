import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const read = (file) => readFileSync(file, 'utf8')
const currentVersion = () => JSON.parse(read('package.json')).version
const run = (command, ...args) =>
  execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim()
const stop = (message) => {
  console.error(message)
  process.exit(1)
}
const changelog = (heading) =>
  ('\n' + read('CHANGELOG.md'))
    .split('\n## ')
    .find((section) => section.split('\n')[0] === heading)
    ?.slice(heading.length)
    .trim()

const printNotes = () => {
  const version = currentVersion()
  const changes = changelog(version)
  if (!changes) stop(`Add a "## ${version}" section to CHANGELOG.md.`)
  const file = `v${version}/kevin-umali-state-prototyping-${version}.tgz`
  console.log(`### Install
Use Node.js 22.13 or later.

\`\`\`sh
npm install -g https://github.com/Kevin-Umali/state-prototyping/releases/download/${file}
\`\`\`

${changes}`)
}

const openPullRequest = (kind) => {
  if (!['patch', 'minor', 'major'].includes(kind)) stop('Usage: bun run release <patch|minor|major>')
  if (run('git', 'status', '--porcelain')) stop('Commit or stash your changes first.')
  run('git', 'switch', '--quiet', 'main')
  run('git', 'pull', '--quiet', '--ff-only')
  const changes = changelog('Unreleased')
  if (!changes) stop('Nothing to release. Add notes under "## Unreleased" in CHANGELOG.md.')

  const version = currentVersion()
  const [major, minor, patch] = version.split('.').map(Number)
  const next = {
    patch: `${major}.${minor}.${patch + 1}`,
    minor: `${major}.${minor + 1}.0`,
    major: `${major + 1}.0.0`,
  }[kind]
  run('git', 'switch', '--quiet', '--create', `release/v${next}`)
  writeFileSync(
    'package.json',
    read('package.json').replace(`"version": "${version}"`, `"version": "${next}"`),
  )
  writeFileSync('README.md', read('README.md').replaceAll(version, next))
  writeFileSync('CHANGELOG.md', read('CHANGELOG.md').replace('## Unreleased', `## ${next}`))
  run('git', 'commit', '--quiet', '--all', '--message', `chore: release v${next}`)
  run('git', 'push', '--quiet', '--set-upstream', 'origin', 'HEAD')
  const body = `Merging this PR publishes v${next}.\n\n${changes}`
  console.log(run('gh', 'pr', 'create', '--base', 'main', '--title', `Release v${next}`, '--body', body))
}

const [command] = process.argv.slice(2)
if (command === 'notes') printNotes()
else openPullRequest(command)
