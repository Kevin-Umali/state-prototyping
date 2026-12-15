import type { StateRegistry } from './prototype-files.mjs'
import { validateTransitions } from './transitions.mjs'

// Treat module exports as untrusted until their shape is checked. Keep fixtures
// and author-only fields out of the catalog returned to the browser.
export const parseRegistry = (input: StateRegistry | undefined) => {
  const errors: string[] = []
  const required = (value: unknown, path: string) => {
    if (typeof value === 'string' && value.trim()) return value.trim()
    errors.push(`states.js: ${path} must be a non-empty string.`)
    return ''
  }
  const optional = (value: unknown, path: string) => (value === undefined ? undefined : required(value, path))

  const title = optional(input?.title, 'title')
  const entry = optional(input?.entry, 'entry')
  const sourceAreas = Array.isArray(input?.areas) ? input.areas : []
  const sourceStates = Array.isArray(input?.states) ? input.states : []
  if (!sourceAreas.length) errors.push('states.js: export a non-empty areas array.')
  if (!sourceStates.length) errors.push('states.js: export a non-empty states array.')

  const areas = Array.from(sourceAreas, (area, index) => ({
    id: required(area?.id, `areas[${index}].id`),
    label: required(area?.label, `areas[${index}].label`),
  }))
  const areaIds = new Set(areas.map((area) => area.id))
  const seen = new Set<string>()
  const states = Array.from(sourceStates, (state, index) => {
    const path = `states[${index}]`
    const id = required(state?.id, path + '.id')
    const area = required(state?.area, path + '.area')
    const label = required(state?.label, path + '.label')
    const description = optional(state?.description, path + '.description')
    const owner = optional(state?.owner, path + '.owner')
    if (id && seen.has(id)) errors.push(`states.js: duplicate state id "${id}".`)
    seen.add(id)
    if (area && !areaIds.has(area)) errors.push(`states.js: state "${id}" uses unknown area "${area}".`)
    return { id, area, label, description, owner, kind: state?.kind, transitions: state?.transitions }
  })
  errors.push(...validateTransitions(states).map((message) => 'states.js: ' + message))
  if (errors.length) return { errors }

  const registry = {
    title,
    entry,
    areas,
    states: states.map((state) => ({
      ...state,
      transitions: state.transitions?.map(({ action, to, afterMs }) => ({
        action: action.trim(),
        to,
        afterMs,
      })),
    })),
  }
  return { registry, errors }
}
