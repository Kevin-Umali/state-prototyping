#!/usr/bin/env node
import { runIfMain } from './lib/entrypoint.mjs'
// Scaffold only project-specific files. The CLI serves one version of the review UI.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateTransitions } from './lib/transitions.mjs'
import { readLocks } from './lib/locks.mjs'
import { errorMessage } from './lib/prototype-files.mjs'
import type { PrototypeArea } from './lib/prototype-files.mjs'

// Emitted scripts live in dist/scripts; templates stay at the package root.
const ASSETS_DIRECTORY = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets')
const SHELL_DIRECTORY = join(ASSETS_DIRECTORY, 'review-shell')
const MIRROR_DIRECTORY = join(ASSETS_DIRECTORY, 'mirror')
const STACKS = ['vanilla', 'react']
const TEMPLATE_FILES = ['states.js', 'notes.js', 'spec.js', 'measure.html']
const EXIT_BAD_ARGUMENTS = 2
const EXIT_CONFLICT = 3

const STATE_DEFAULTS = {
  owner: 'Prototype (new UI)',
  boundary: 'No network. Fixture data only.',
  limits: 'Does not prove native, live or persisted behavior.',
}
const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

const HELP = `Usage: state-prototyping init <target-dir> --stack <${STACKS.join('|')}> [--project <dir>] [--before-only | --no-comparison] [--no-highlights] [--states <file.json>] [--force]

Creates prototype settings, states.js,
notes.js, spec.js, measure.html and the frame page(s), creates mirror/ when After is present, and for Vite adds a prototype-only
vite.config.mjs with the mirror plugin.
Existing folders and files are left alone unless --force is given.
--before-only    production preview only (before/frame.html); no After, mirror or highlights
--no-comparison  single editable preview (after/frame.html only); highlights go with it
--no-highlights  keep the comparison but build no highlights, inspector or legend
--project <dir>  the project root, written to spec.js as a relative projectRoot (default: the working directory)
--states <file>  JSON array of { id, area, label, description, owner?, kind?, transitions?: [{ action, to, afterMs? }] }; writes states.js with boundary, limits and fixture defaults
Prints JSON: created, skipped, flags, next. The templates document their own shapes.

Exit codes: 0 done, ${EXIT_BAD_ARGUMENTS} bad arguments, ${EXIT_CONFLICT} target exists (use --force).`

interface InitArguments {
  help: boolean
  force: boolean
  beforeOnly: boolean
  noComparison: boolean
  noHighlights: boolean
  stack: string | undefined
  statesFile: string | undefined
  hasStatesFlag: boolean
  project: string | undefined
  target: string | undefined
}

interface InventoryEntry {
  id: string
  area: string
  label: string
  description: string
  owner?: unknown
  boundary?: unknown
  limits?: unknown
  fixture?: unknown
  kind?: unknown
  transitions?: unknown
}

interface ProjectPackage {
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
}

function fail(message: string, code: number): never {
  console.error(`Error: ${message}`)
  process.exit(code)
}

const readArguments = (argv: string[]): InitArguments => {
  const flags = new Set(argv.filter((argument) => argument.startsWith('--') && !argument.includes('=')))
  const stackIndex = argv.indexOf('--stack')
  const stack = stackIndex === -1 ? undefined : argv[stackIndex + 1]
  const statesIndex = argv.indexOf('--states')
  const statesFile = statesIndex === -1 ? undefined : argv[statesIndex + 1]
  const projectIndex = argv.indexOf('--project')
  const project = projectIndex === -1 ? '.' : argv[projectIndex + 1]
  const target = argv.find(
    (argument, index) =>
      !argument.startsWith('--') && !['--stack', '--states', '--project'].includes(argv[index - 1]),
  )
  return {
    help: flags.has('--help'),
    force: flags.has('--force'),
    beforeOnly: flags.has('--before-only'),
    noComparison: flags.has('--no-comparison'),
    noHighlights: flags.has('--no-highlights'),
    stack,
    statesFile,
    hasStatesFlag: statesIndex !== -1,
    project,
    target,
  }
}

export const runCommand = async (argumentsInput: string[]): Promise<void> => {
  const {
    help,
    force,
    beforeOnly,
    noComparison,
    noHighlights,
    stack,
    statesFile,
    hasStatesFlag,
    project,
    target,
  } = readArguments(argumentsInput)
  if (help) {
    console.log(HELP)
    process.exit(0)
  }
  if (beforeOnly && noComparison)
    fail('--before-only and --no-comparison are mutually exclusive.', EXIT_BAD_ARGUMENTS)
  if (!target) fail(`a target directory is required.\n${HELP}`, EXIT_BAD_ARGUMENTS)
  if (!project || !existsSync(resolve(project)))
    fail(`--project must be an existing folder. Received: "${project ?? ''}".`, EXIT_BAD_ARGUMENTS)
  if (!stack || !STACKS.includes(stack))
    fail(`--stack must be one of: ${STACKS.join(', ')}. Received: "${stack ?? ''}".`, EXIT_BAD_ARGUMENTS)

  const toLabel = (id: string): string =>
    id.replace(/-/g, ' ').replace(/^./, (letter) => letter.toUpperCase())

  // Turns the agent's inventory into states.js. Validated before anything is copied, so a bad file leaves the target untouched.
  const buildStatesSource = (file: string): string => {
    let inventory: unknown
    try {
      inventory = JSON.parse(readFileSync(resolve(file), 'utf8'))
    } catch (error) {
      fail(`--states ${file}: ${errorMessage(error)}`, EXIT_BAD_ARGUMENTS)
    }
    if (!Array.isArray(inventory) || !inventory.length)
      fail('--states: the file must hold a non-empty JSON array.', EXIT_BAD_ARGUMENTS)
    const problems: string[] = []
    const seen = new Set<unknown>()
    const entries: unknown[] = inventory
    entries.forEach((value, index) => {
      const entry = value as Record<string, unknown> | null | undefined
      const name = `[${index}]${entry?.id ? ` "${entry.id}"` : ''}`
      ;['id', 'area', 'label', 'description']
        .filter((field) => {
          const value = entry?.[field]
          return typeof value !== 'string' || !value.trim()
        })
        .forEach((field) => problems.push(`${name} needs a non-empty string "${field}".`))
      if (entry?.owner !== undefined && (typeof entry.owner !== 'string' || !entry.owner.trim()))
        problems.push(`${name} owner must be a non-empty string.`)
      if (typeof entry?.id === 'string' && !ID_PATTERN.test(entry.id))
        problems.push(`${name} id must be lowercase and hyphenated.`)
      if (seen.has(entry?.id)) problems.push(`${name} duplicate id.`)
      seen.add(entry?.id)
    })
    problems.push(...validateTransitions(inventory))
    if (problems.length) fail(`--states ${file}:\n  ${problems.join('\n  ')}`, EXIT_BAD_ARGUMENTS)

    // An area given as plain text ("Billing card") becomes a kebab-case id with the text as its label.
    const toAreaId = (area: string): string =>
      area
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'main'
    const areas: PrototypeArea[] = []
    const states = (entries as InventoryEntry[]).map((entry) => {
      const areaId = toAreaId(entry.area)
      if (!areas.some((area) => area.id === areaId))
        areas.push({
          id: areaId,
          label: ID_PATTERN.test(entry.area) ? toLabel(entry.area) : entry.area.trim(),
        })
      const { owner, ...rest } = entry
      return {
        id: rest.id,
        area: areaId,
        label: rest.label,
        description: rest.description,
        owner: owner || STATE_DEFAULTS.owner,
        boundary: rest.boundary || STATE_DEFAULTS.boundary,
        limits: rest.limits || STATE_DEFAULTS.limits,
        fixture: rest.fixture ?? {},
        ...(rest.kind !== undefined ? { kind: rest.kind } : {}),
        ...(rest.transitions !== undefined ? { transitions: rest.transitions } : {}),
      }
    })
    const asSource = (value: unknown): string =>
      JSON.stringify(value, null, 2).replace(/^(\s*)"(\w+)":/gm, '$1$2:')
    return `// State registry: one source for the review shell list, navigation and each preview's fixture.\nexport const areas = ${asSource(areas)};\n\nexport const states = ${asSource(states)};\n`
  }

  if (hasStatesFlag && !statesFile) fail('--states needs a file path.', EXIT_BAD_ARGUMENTS)
  const statesSource = statesFile ? buildStatesSource(statesFile) : undefined

  const targetDirectory = resolve(target)
  try {
    if (readLocks(targetDirectory).length)
      fail('prototype has locked areas; explicitly unlock them before reinitializing.', EXIT_CONFLICT)
  } catch (error) {
    fail(`cannot verify prototype locks: ${errorMessage(error)}`, EXIT_CONFLICT)
  }
  const existingPackagePath = join(targetDirectory, 'package.json')
  if (
    existsSync(existingPackagePath) &&
    !force &&
    (JSON.parse(readFileSync(existingPackagePath, 'utf8')) as { type?: unknown }).type !== 'module'
  )
    fail('prototype package.json needs type: module; use --force to update it.', EXIT_CONFLICT)
  mkdirSync(targetDirectory, { recursive: true })
  const created: string[] = []
  const skipped: string[] = []

  const copyFile = (sourcePath: string, label: string): void => {
    const destinationPath = join(targetDirectory, label)
    if (existsSync(destinationPath) && !force) {
      skipped.push(label)
      return
    }
    mkdirSync(dirname(destinationPath), { recursive: true })
    cpSync(sourcePath, destinationPath)
    created.push(label)
  }
  const copyTemplate = (template: string, label: string = template): void =>
    copyFile(join(SHELL_DIRECTORY, 'templates', template), label)

  const packagePath = join(targetDirectory, 'package.json')
  if (!existsSync(packagePath) || force) {
    const existingPackage = existsSync(packagePath)
      ? (JSON.parse(readFileSync(packagePath, 'utf8')) as Record<string, unknown>)
      : {}
    writeFileSync(
      packagePath,
      JSON.stringify({ ...existingPackage, private: true, type: 'module' }, null, 2) + '\n',
    )
    created.push('package.json')
  } else {
    if ((JSON.parse(readFileSync(packagePath, 'utf8')) as { type?: unknown }).type !== 'module')
      fail('prototype package.json needs type: module; use --force to update it.', EXIT_CONFLICT)
    skipped.push('package.json')
  }
  copyFile(join(SHELL_DIRECTORY, 'core', 'constants.js'), 'core/constants.js')
  TEMPLATE_FILES.forEach((file) => copyTemplate(file))
  if (statesSource) {
    const statesPath = join(targetDirectory, 'states.js')
    // copyTemplate leaves an existing states.js alone unless --force; --states follows the same rule.
    if (created.includes('states.js')) writeFileSync(statesPath, statesSource)
  }
  ;(beforeOnly ? ['before'] : noComparison ? ['after'] : ['before', 'after']).forEach((side) => {
    if (stack === 'react')
      ['frame.html', 'frame.tsx'].forEach((file) => copyTemplate(`react-frame/${file}`, `${side}/${file}`))
    else copyTemplate('frame.html', `${side}/frame.html`)
  })

  if (created.includes('spec.js')) {
    const specPath = join(targetDirectory, 'spec.js')
    const projectRoot = relative(targetDirectory, resolve(project)).split('\\').join('/') || '.'
    writeFileSync(
      specPath,
      readFileSync(specPath, 'utf8').replace(
        /export const projectRoot = '[^']*';/,
        `export const projectRoot = '${projectRoot}';`,
      ),
    )
  }

  const readProjectDependencies = (): Record<string, string> => {
    const packagePath = join(resolve(project), 'package.json')
    if (!existsSync(packagePath)) return {}
    const packageJson = JSON.parse(readFileSync(packagePath, 'utf8')) as ProjectPackage
    return { ...packageJson.dependencies, ...packageJson.devDependencies }
  }
  const usesVite = 'vite' in readProjectDependencies()
  if (usesVite)
    ['vite-plugin-mirror.mjs', 'vite.config.mjs'].forEach((file) =>
      copyFile(join(MIRROR_DIRECTORY, file), file),
    )
  if (!beforeOnly) {
    const mirrorPath = join(targetDirectory, 'mirror')
    if (existsSync(mirrorPath)) skipped.push('mirror/')
    else {
      mkdirSync(mirrorPath)
      created.push('mirror/')
    }
  }

  // Feature flags live in core/constants.js. Set them here so nobody edits the copied shell by hand.
  const setFlag = (name: string, value: boolean): void => {
    const constantsPath = join(targetDirectory, 'core', 'constants.js')
    const source = readFileSync(constantsPath, 'utf8')
    writeFileSync(
      constantsPath,
      source.replace(new RegExp(`(export const ${name} = )(true|false)`), `$1${value}`),
    )
  }
  const flags = {
    beforeOnly,
    comparison: !noComparison && !beforeOnly,
    highlights: !noHighlights && !noComparison && !beforeOnly,
  }
  if (created.includes('core/constants.js')) {
    setFlag('BEFORE_ONLY', beforeOnly)
    setFlag('COMPARISON_ENABLED', flags.comparison)
    setFlag('CHANGE_TRACKING_ENABLED', flags.highlights)
  }

  console.log(
    JSON.stringify(
      {
        target: targetDirectory,
        stack,
        flags,
        created,
        skipped,
        next: [
          ...(stack === 'react' && !existsSync(join(targetDirectory, 'vite.config.mjs'))
            ? [
                'This starter needs Vite to serve frame.tsx. For other stacks, point frame.html at a browser-ready module before running the viewer.',
              ]
            : []),
          statesSource
            ? "Fill each state's fixture in states.js."
            : 'Replace the example in states.js with the real inventory (or rerun with --states).',
          beforeOnly
            ? 'Before imports the production view and renders state.fixture.'
            : noComparison
              ? 'Render the proposed view in After with state.fixture.'
              : 'Frames: Before imports production, After imports the mirror copy. Pass state.fixture as the view model.',
          usesVite
            ? 'A Before view that calls its data hook: map the hook to a fixture in STUBS in vite.config.mjs.'
            : beforeOnly
              ? 'No Vite: production imports must resolve where the files sit.'
              : 'No Vite: mirror imports must resolve where the files sit.',
          `Open the project library: state-prototyping dev ${JSON.stringify(resolve(project))}.`,
        ],
      },
      null,
      2,
    ),
  )
  if (skipped.length && !created.length) process.exit(EXIT_CONFLICT)
}

await runIfMain(import.meta.url, runCommand)
