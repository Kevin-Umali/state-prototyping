import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { Feedback, State } from './types.js'

const text = z.string().max(20000)
const feedbackSchema = z.object({
  revision: z.number().int().nonnegative(),
  notes: z.record(z.string(), text),
  reviewed: z.array(text),
  annotations: z.array(
    z.object({
      id: text,
      selector: text,
      label: text,
      state: text,
      comment: text,
      side: z.enum(['before', 'after']).optional(),
      width: z.number().positive(),
      theme: z.enum(['light', 'dark']),
      owner: text.optional(),
    }),
  ),
})
const file = (directory: string) => join(directory, '.review-feedback.json')
export function readFeedback(directory: string): Feedback {
  if (!existsSync(join(directory, 'states.js')))
    throw new Error('Expected a prototype directory containing states.js')
  if (!existsSync(file(directory))) return { revision: 0, notes: {}, reviewed: [], annotations: [] }
  return feedbackSchema.parse(JSON.parse(readFileSync(file(directory), 'utf8')))
}
export function saveFeedback(directory: string, input: unknown, states: State[]) {
  const parsed = feedbackSchema.safeParse(input)
  if (!parsed.success) throw new Error('Invalid feedback. Check the annotation fields and note lengths.')
  const data = parsed.data
  const ids = new Set(states.map((state) => state.id))
  const references = [
    ...Object.keys(data.notes),
    ...data.reviewed,
    ...data.annotations.map((pin) => pin.state),
  ]
  if (references.some((id) => !ids.has(id))) throw new Error('Invalid feedback. Unknown state ID.')
  if (readFeedback(directory).revision !== data.revision)
    throw new Error('Feedback changed in another tab. Reload before saving.')
  const temp = file(directory) + '.' + randomUUID()
  data.revision++
  writeFileSync(temp, JSON.stringify(data, null, 2) + '\n', { mode: 0o600, flag: 'wx' })
  renameSync(temp, file(directory))
  return data.revision
}
