import type { State } from '../../types.js'

// Stop at the first decision. Never guess which user action leads to a response.
export function nextResult(states: Map<string, State>, start: State) {
  const visited = new Set<string>()
  let state: State | undefined = start
  while (state && !visited.has(state.id)) {
    visited.add(state.id)
    const edges: NonNullable<State['transitions']> = state.transitions ?? []
    if (edges.length !== 1) {
      const defaultIndex = edges.findIndex((edge) => edge.afterMs !== undefined)
      if (defaultIndex < 0) return
      return {
        id: state.id,
        label: state.label,
        defaultIndex,
        options: edges.map((edge) => ({ ...edge, label: states.get(edge.to)!.label })),
      }
    }
    state = states.get(edges[0].to)
  }
}
