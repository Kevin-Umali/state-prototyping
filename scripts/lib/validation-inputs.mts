import type { PrototypeNotes, PrototypeReason } from './prototype-files.mjs'

export const isRecord = (value: unknown): value is Record<string, unknown> => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === null || prototype === Object.prototype
}

export const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim() !== ''

export const readArray = (value: unknown, name: string, errors: string[]): unknown[] => {
  if (value === undefined) return []
  if (Array.isArray(value)) return Array.from(value)
  errors.push(`${name} must be an array.`)
  return []
}

export const readStrings = (
  value: unknown,
  name: string,
  description: string,
  errors: string[],
): string[] => {
  if (!Array.isArray(value)) {
    errors.push(`${name} must be an array of ${description}.`)
    return []
  }
  return Array.from(value).flatMap((item, index) => {
    if (isNonEmptyString(item)) return [item]
    errors.push(`${name}[${index}] must be a non-empty string.`)
    return []
  })
}

export const readReasons = (value: unknown, name: string, errors: string[]): PrototypeReason[] =>
  readArray(value, name, errors).flatMap((reason, index) => {
    const path = `${name}[${index}]`
    if (!isRecord(reason)) {
      errors.push(`${path} must be an object with "selector" and "why" strings.`)
      return []
    }
    if (!isNonEmptyString(reason.selector)) errors.push(`${path}.selector must be a non-empty string.`)
    if (!isNonEmptyString(reason.why))
      errors.push(`${path}.why must be a non-empty string explaining the change.`)
    const props =
      reason.props === undefined
        ? undefined
        : readStrings(reason.props, `${path}.props`, 'property names', errors)
    return [
      {
        selector: typeof reason.selector === 'string' ? reason.selector : '',
        why: typeof reason.why === 'string' ? reason.why : '',
        props,
      },
    ]
  })

export const parseNotes = (
  input: { notes?: unknown; reasons?: unknown },
  errors: string[],
): { notes: PrototypeNotes; reasons: PrototypeReason[] } => {
  const notes: PrototypeNotes = {}
  const source = input.notes === undefined ? {} : input.notes
  if (!isRecord(source)) errors.push('notes.js: notes must be an object with note lists and maps.')
  else {
    for (const field of ['lockedAreas', 'shared'] as const) {
      if (source[field] !== undefined)
        notes[field] = readStrings(
          source[field],
          `notes.js: notes.${field}`,
          field === 'lockedAreas' ? 'area ids' : 'note strings',
          errors,
        )
    }
    for (const field of ['areas', 'states'] as const) {
      const map = source[field]
      if (map === undefined) continue
      if (!isRecord(map)) {
        errors.push(`notes.js: notes.${field} must be an object mapping ids to arrays of note strings.`)
        continue
      }
      notes[field] = Object.fromEntries(
        Object.entries(map).map(([id, lines]) => [
          id,
          readStrings(lines, `notes.js: notes.${field}[${JSON.stringify(id)}]`, 'note strings', errors),
        ]),
      )
    }
  }
  return { notes, reasons: readReasons(input.reasons, 'notes.js: reasons', errors) }
}
