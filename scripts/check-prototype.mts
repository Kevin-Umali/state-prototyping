#!/usr/bin/env node
import { runIfMain } from './lib/entrypoint.mjs'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { validateTransitions } from './lib/transitions.mjs'
import { checkLocks } from './lib/locks.mjs'
import { checkSpec } from './lib/check-spec.mjs'
import { errorMessage, loadModuleIfPresent, readProjectRoot } from './lib/prototype-files.mjs'
import type { NotesModule, PrototypeSpec, StateRegistry } from './lib/prototype-files.mjs'

const REQUIRED_STATE_FIELDS = ['id', 'area', 'label', 'description']
const RECOMMENDED_STATE_FIELDS = ['owner', 'boundary', 'limits', 'fixture'] // shown in the fixture details and read by the frame
const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/ // ids go in the URL, so keep them lowercase and hyphenated
const EXIT_PROBLEMS = 2

const HELP = `Usage: state-prototyping validate [prototype-dir]   (default: current directory)

Validates states.js, notes.js and spec.js, scans mirror/ for patches (override CSS, variant selectors,
runtime branches on which frame is showing, imports into the prototype), warns when a mirrored production file
changed since its base hash, and looks for before/frame.html and after/frame.html. Prints JSON.
Exit codes: 0 no problems, ${EXIT_PROBLEMS} problems found (listed in "errors"), 1 the files could not be loaded.`

export const runCommand = async (argumentsInput: string[]): Promise<void> => {
  const [directoryArgument = '.'] = argumentsInput
  if (directoryArgument === '--help') {
    console.log(HELP)
    process.exit(0)
  }
  const directory = resolve(directoryArgument)

  const loadModule = async <Module extends object>(file: string): Promise<Module> => {
    try {
      return (await import(pathToFileURL(join(directory, file)).href)) as Module
    } catch (error) {
      console.error(`Error: could not load ${file} from ${directory}: ${errorMessage(error)}`)
      process.exit(1)
    }
  }

  const listIds = (ids: string[]): string => ids.join(', ') || 'none'
  const findUnknown = (keys: string[], knownIds: string[]): string[] =>
    keys.filter((key) => !knownIds.includes(key))

  const { areas = [], states = [] } = await loadModule<StateRegistry>('states.js')
  const { notes = {}, reasons = [] } = await loadModule<NotesModule>('notes.js')
  const errors = validateTransitions(states).map((error) => `states.js: ${error}`)
  errors.push(...checkLocks(directory))
  const warnings: string[] = []
  const areaIds = areas.map((area) => area.id)
  const stateIds = states.map((state) => state.id)

  if (!states.length) errors.push('states.js: no states found. Export a non-empty `states` array.')
  if (!areas.length) errors.push('states.js: no areas found. Export a non-empty `areas` array.')
  stateIds
    .filter((id, index) => stateIds.indexOf(id) !== index)
    .forEach((id) => errors.push(`states.js: duplicate state id "${id}".`))
  states.forEach((state) => {
    REQUIRED_STATE_FIELDS.filter((field) => !state[field]).forEach((field) =>
      errors.push(`states.js: state "${state.id ?? '(no id)'}" is missing "${field}".`),
    )
    RECOMMENDED_STATE_FIELDS.filter((field) => state[field] === undefined).forEach((field) =>
      warnings.push(`states.js: state "${state.id}" has no "${field}".`),
    )
    if (state.area && !areaIds.includes(state.area))
      errors.push(
        `states.js: state "${state.id}" uses unknown area "${state.area}". Areas: ${listIds(areaIds)}.`,
      )
  })

  ;[...areaIds, ...stateIds]
    .filter((id) => id && !ID_PATTERN.test(id))
    .forEach((id) =>
      warnings.push(`states.js: id "${id}" should be lowercase and hyphenated, for example "card-declined".`),
    )

  findUnknown(notes.lockedAreas ?? [], areaIds).forEach((id) =>
    errors.push(`notes.js: lockedAreas has unknown area "${id}". Areas: ${listIds(areaIds)}.`),
  )
  findUnknown(Object.keys(notes.areas ?? {}), areaIds).forEach((id) =>
    errors.push(`notes.js: notes.areas has unknown area "${id}". Areas: ${listIds(areaIds)}.`),
  )
  findUnknown(Object.keys(notes.states ?? {}), stateIds).forEach((id) =>
    errors.push(`notes.js: notes.states has unknown state "${id}". States: ${listIds(stateIds)}.`),
  )
  reasons.forEach((reason, index) => {
    if (!reason.selector || typeof reason.selector !== 'string')
      errors.push(`notes.js: reasons[${index}] needs a selector string.`)
    if (!reason.why || typeof reason.why !== 'string')
      errors.push(`notes.js: reasons[${index}] needs a non-empty "why".`)
    if (reason.props && !Array.isArray(reason.props))
      errors.push(`notes.js: reasons[${index}].props must be an array of property names.`)
  })

  const constantsPath = join(directory, 'core', 'constants.js')
  const constantsSource = existsSync(constantsPath) ? readFileSync(constantsPath, 'utf8') : ''
  const isBeforeOnly = /BEFORE_ONLY\s*=\s*true/.test(constantsSource)
  const isSinglePreview = /COMPARISON_ENABLED\s*=\s*false/.test(constantsSource)
  const isTrackingOff = /CHANGE_TRACKING_ENABLED\s*=\s*false/.test(constantsSource)

  // Only nag once the author has started writing notes; a fresh prototype has none.
  const hasNotes =
    [notes.lockedAreas, notes.shared].some((list) => list?.length) ||
    [notes.areas, notes.states].some((map) => Object.keys(map ?? {}).length) ||
    reasons.length > 0
  const statesWithoutNotes = stateIds.filter((id) => !(notes.states ?? {})[id]?.length)
  if (!isSinglePreview && !isTrackingOff && hasNotes && statesWithoutNotes.length)
    warnings.push(
      `notes.js: no notes.states entry for ${statesWithoutNotes.length} state(s): ${listIds(statesWithoutNotes)}.`,
    )
  ;(isBeforeOnly ? ['before'] : isSinglePreview ? ['after'] : ['before', 'after'])
    .filter((side) => !existsSync(join(directory, side, 'frame.html')))
    .forEach((side) => warnings.push(`${side}/frame.html not found.`))

  const spec = await loadModuleIfPresent<PrototypeSpec>(directory, 'spec.js').catch((error: unknown) => {
    errors.push(`spec.js: could not load: ${errorMessage(error)}`)
    return undefined
  })
  const { staleMirrors, ...specCounts } = checkSpec({
    spec,
    notes,
    reasons,
    areaIds,
    stateIds,
    prototypeDirectory: directory,
    projectRoot: readProjectRoot(directory, spec),
    errors,
    warnings,
  })
  if (spec && !existsSync(join(directory, 'measure.html')))
    warnings.push('measure.html not found. Rerun state-prototyping init to add it.')

  console.log(
    JSON.stringify(
      {
        ok: !errors.length,
        counts: {
          areas: areas.length,
          states: states.length,
          reasons: reasons.length,
          ...specCounts,
        },
        staleMirrors,
        errors,
        warnings,
      },
      null,
      2,
    ),
  )
  if (errors.length) process.exit(EXIT_PROBLEMS)
}

await runIfMain(import.meta.url, runCommand)
