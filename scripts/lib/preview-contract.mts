import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { PrototypeArea, PrototypeState } from './prototype-files.mjs'

// Both validation and discovery must agree on what the local server can open.
export const inspectPreview = (
  directory: string,
  areas: PrototypeArea[],
  states: PrototypeState[],
  entry?: string,
) => {
  const errors: string[] = []
  if (new Set(areas.map((area) => area.id)).size !== areas.length)
    errors.push('states.js: use unique area IDs.')
  if (entry !== undefined && !states.some((state) => state.id === entry))
    errors.push('states.js: unknown entry state ' + entry)
  const file = join(directory, 'core/constants.js')
  const flags = existsSync(file) ? readFileSync(file, 'utf8') : undefined
  if (flags === undefined)
    return {
      beforeOnly: false,
      comparison: false,
      tracking: false,
      errors: [...errors, 'Missing core/constants.js'],
    }
  const beforeOnly = /BEFORE_ONLY\s*=\s*true/.test(flags)
  const comparison = !beforeOnly && !/COMPARISON_ENABLED\s*=\s*false/.test(flags)
  const tracking = comparison && !/CHANGE_TRACKING_ENABLED\s*=\s*false/.test(flags)
  const sides = comparison ? ['before', 'after'] : [beforeOnly ? 'before' : 'after']
  for (const side of sides) {
    const frame = join(directory, side, 'frame.html')
    if (!existsSync(frame)) {
      errors.push('Missing ' + side + '/frame.html')
      continue
    }
    if (!/<script\b[^>]*\bsrc\s*=\s*["'](?:\.\/)?frame\.tsx["']/.test(readFileSync(frame, 'utf8'))) continue
    if (!existsSync(join(directory, side, 'frame.tsx'))) errors.push('Missing ' + side + '/frame.tsx')
    if (!existsSync(join(directory, 'vite.config.mjs')))
      errors.push(
        side +
          '/frame.tsx needs the Vite adapter. Use a Vite project or point frame.html at a browser-ready module.',
      )
  }
  return { beforeOnly, comparison, tracking, errors }
}
