import type { Feedback, Flow } from '../../types.js'
export async function saveFeedback(flowKey: string, feedback: Feedback): Promise<number> {
  const response = await fetch('/feedback?flow=' + encodeURIComponent(flowKey), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(feedback),
  })
  if (!response.ok) throw new Error(await response.text())
  const { revision } = await response.json()
  return revision
}
export function notedStates(feedback: Feedback) {
  const result = new Set(feedback.annotations.map((pin) => pin.state))
  for (const [id, note] of Object.entries(feedback.notes)) if (note.trim()) result.add(id)
  return result
}
export const reviewedStates = (flow: Flow, { reviewed }: Feedback) =>
  flow.states.map((state) => state.id).filter((id) => reviewed.includes(id))
export const agentNotes = (flow: Flow, { notes, annotations }: Feedback) =>
  flow.states
    .map((state) => {
      const lines = annotations
        .filter((pin) => pin.state === state.id)
        .map(
          (pin) =>
            `${pin.side ?? 'after'} · ${pin.selector} · ${pin.width}px · ${pin.theme} — ${pin.comment}`,
        )
      if (notes[state.id]?.trim()) lines.unshift(notes[state.id])
      return lines.length ? [`${flow.title} / ${state.label} [${state.id}]`, ...lines].join('\n') : ''
    })
    .filter(Boolean)
    .join('\n\n')
