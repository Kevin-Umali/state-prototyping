import { z } from 'zod'
import type { CatalogItem } from './types.js'
const field = z.string().trim().min(1)
const registrySchema = z.object({
  title: field.optional(),
  entry: field.optional(),
  areas: z.array(z.object({ id: field, label: field })),
  states: z.array(
    z.object({
      id: field,
      area: field,
      label: field,
      description: z.string().optional(),
      owner: z.string().optional(),
      kind: field.optional(),
      transitions: z.array(z.object({ action: field, to: field, afterMs: z.number().optional() })).optional(),
    }),
  ),
})
import { existsSync, readdirSync, readFileSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { loadModuleIfPresent } from '../scripts/lib/prototype-files.mjs'
import { validateTransitions } from '../scripts/lib/transitions.mjs'
import { readFeedback } from './feedback.mjs'
import { readLocks, checkLocks } from '../scripts/lib/locks.mjs'

const titleFor = (name: string) =>
  name.replaceAll('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
export const dirFor = (project: string, key: string) => join(project, '.state-prototype', ...key.split('/'))
const directories = (path: string) =>
  existsSync(path) && !lstatSync(path).isSymbolicLink()
    ? readdirSync(path, { withFileTypes: true })
        .filter((item) => item.isDirectory() && !item.name.startsWith('.') && item.name !== 'node_modules')
        .map((item) => item.name)
    : []
export const discover = async (project: string): Promise<CatalogItem[]> => {
  if (!lstatSync(project).isDirectory()) throw new Error('Expected a project directory.')
  const keys = []
  for (const name of directories(join(project, '.state-prototype'))) {
    const root = dirFor(project, name)
    if (existsSync(join(root, 'states.js'))) keys.push(name)
    else
      for (const child of directories(root))
        if (existsSync(join(root, child, 'states.js'))) keys.push(name + '/' + child)
  }
  return Promise.all(
    keys.map(async (key) => {
      const parts = key.split('/')
      const item = { key, folder: parts.length === 2 ? parts[0] : '', title: titleFor(parts.at(-1)!) }
      const directory = dirFor(project, key)
      try {
        for (const name of ['states.js', 'notes.js', 'core/constants.js'])
          if (!existsSync(join(directory, name))) throw new Error('Missing ' + name)
        const registry = registrySchema.parse(await loadModuleIfPresent(directory, 'states.js'))
        const flags = readFileSync(join(directory, 'core/constants.js'), 'utf8')
        const beforeOnly = /BEFORE_ONLY\s*=\s*true/.test(flags)
        const comparison = !beforeOnly && !/COMPARISON_ENABLED\s*=\s*false/.test(flags)
        for (const side of comparison ? ['before', 'after'] : [beforeOnly ? 'before' : 'after'])
          if (!existsSync(join(directory, side, 'frame.html')))
            throw new Error('Missing ' + side + '/frame.html')
        const { areas, states } = registry
        if (new Set(areas.map((area) => area.id)).size !== areas.length)
          throw new Error('Use unique area IDs.')
        const known = new Set(states.map((state) => state.id))
        if (!states.length || known.size !== states.length)
          throw new Error('State IDs must be unique and the registry cannot be empty.')
        const errors = validateTransitions(states)
        if (errors.length) throw new Error(errors.join(' '))
        for (const state of states) {
          if (!state.id || !state.label || !areas.some((area) => area.id === state.area))
            throw new Error('Check the state and area for ' + state.id)
        }
        const entry = registry.entry ?? states[0].id
        if (!known.has(entry)) throw new Error('Unknown entry state ' + entry)
        return {
          ...item,
          title: registry.title || item.title,
          areas,
          states,
          entry,
          base: '',
          comparison,
          tracking: comparison && !/CHANGE_TRACKING_ENABLED\s*=\s*false/.test(flags),
          beforeOnly,
          feedback: readFeedback(directory),
          lockedAreas: readLocks(directory),
          violations: checkLocks(directory),
        }
      } catch (error) {
        return { ...item, error: error instanceof Error ? error.message : String(error) }
      }
    }),
  )
}
