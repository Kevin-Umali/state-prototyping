import type { CatalogItem } from './types.js'
import { existsSync, readdirSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { loadModuleIfPresent } from '../scripts/lib/prototype-files.mjs'
import { inspectPreview } from '../scripts/lib/preview-contract.mjs'
import { parseRegistry } from '../scripts/lib/registry.mjs'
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
        for (const name of ['states.js', 'notes.js'])
          if (!existsSync(join(directory, name))) throw new Error('Missing ' + name)
        const parsed = parseRegistry(await loadModuleIfPresent(directory, 'states.js'))
        if (!parsed.registry) throw new Error(parsed.errors.join(' '))
        const registry = parsed.registry
        const { areas, states } = registry
        const { beforeOnly, comparison, tracking, errors } = inspectPreview(
          directory,
          areas,
          states,
          registry.entry,
        )
        if (errors.length) throw new Error(errors.join(' '))
        const entry = registry.entry ?? states[0].id
        return {
          ...item,
          title: registry.title || item.title,
          areas,
          states,
          entry,
          base: '',
          comparison,
          tracking,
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
