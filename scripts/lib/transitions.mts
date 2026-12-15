// Shared inventory validation; the graph never needs inferred transitions.
const asRecord = (value: unknown): Record<string, unknown> | undefined =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : undefined

export const validateTransitions = (states: readonly unknown[]): string[] => {
  const errors: string[] = []
  const ids = new Set(states.map((state) => asRecord(state)?.id))
  states.forEach((state, stateIndex) => {
    const record = asRecord(state)
    const name = `state "${record?.id ?? stateIndex}"`
    if (record?.kind !== undefined && (typeof record.kind !== 'string' || !record.kind.trim()))
      errors.push(`${name}.kind must be a non-empty string.`)
    if (record?.transitions === undefined) return
    if (!Array.isArray(record.transitions)) {
      errors.push(`${name}.transitions must be an array.`)
      return
    }
    const transitions: unknown[] = Array.from(record.transitions)
    if (transitions.filter((item) => asRecord(item)?.afterMs !== undefined).length > 1)
      errors.push(`${name}.transitions can have only one timed outcome.`)
    transitions.forEach((value, index) => {
      const transition = asRecord(value)
      const label = `${name}.transitions[${index}]`
      const delay = transition?.afterMs
      if (
        delay !== undefined &&
        (typeof delay !== 'number' || !Number.isInteger(delay) || delay < 1 || delay > 2147483647)
      )
        errors.push(`${label}.afterMs must be a positive integer up to 2147483647.`)
      if (typeof transition?.action !== 'string' || !transition.action.trim())
        errors.push(`${label}.action must be a non-empty string.`)
      if (typeof transition?.to !== 'string' || !ids.has(transition.to))
        errors.push(`${label}.to must name an existing state.`)
    })
  })
  return errors
}
