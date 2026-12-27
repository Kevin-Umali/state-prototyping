import type { Node, XYPosition } from '@xyflow/react'
import type { Flow, State, Theme } from '../../types.js'
import { routeTransitions } from './transitions-routing.js'
import type { TransitionEdge } from './transitions-routing.js'

export type ScreenNodeData = {
  state: State
  base: string
  beforeOnly: boolean
  theme: Theme
  start: boolean
  active: boolean
  noted: boolean
  reviewed: boolean
}

export type ScreenNode = Node<ScreenNodeData, 'screen'>

export interface ScreenGraph {
  initial: ScreenNode[]
  edges: TransitionEdge[]
}

export const CARD = { width: 346, height: 344 }

// Breadth-first placement preserves declared transitions, including cycles and islands.
const layout = (states: ReadonlyMap<string, State>, entry: string): Map<string, XYPosition> => {
  const positions = new Map<string, XYPosition>()
  const visited = new Set<string>()
  let componentTop = 0
  for (const root of [entry, ...states.keys()]) {
    if (!states.has(root) || visited.has(root)) continue
    const queue = [{ id: root, depth: 0 }]
    const rows = new Map<number, number>()
    visited.add(root)
    for (const { id, depth } of queue) {
      const row = rows.get(depth) || 0
      positions.set(id, { x: depth * 530, y: componentTop + row * 480 })
      rows.set(depth, row + 1)
      for (const transition of states.get(id)?.transitions || []) {
        if (states.has(transition.to) && !visited.has(transition.to)) {
          visited.add(transition.to)
          queue.push({ id: transition.to, depth: depth + 1 })
        }
      }
    }
    componentTop += Math.max(...rows.values()) * 480 + 100
  }
  return positions
}

export const createGraph = (flow: Flow): ScreenGraph => {
  const byId = new Map(flow.states.map((state) => [state.id, state]))
  const transitions = flow.states.flatMap((state) =>
    (state.transitions || []).flatMap((transition, index) =>
      byId.has(transition.to)
        ? [
            {
              id: JSON.stringify([state.id, index, transition.to]),
              source: state.id,
              target: transition.to,
              label: transition.action,
            },
          ]
        : [],
    ),
  )
  const positions = transitions.length ? layout(byId, flow.entry) : new Map<string, XYPosition>()
  const initial: ScreenNode[] = flow.states.map((state, index) => ({
    id: state.id,
    type: 'screen',
    data: {
      state,
      base: flow.base,
      beforeOnly: flow.beforeOnly,
      theme: 'light',
      start: transitions.length > 0 && state.id === flow.entry,
      active: state.id === flow.entry,
      noted: false,
      reviewed: false,
    },
    ...CARD,
    ariaLabel: state.label,
    position: positions.get(state.id) || { x: (index % 3) * 392, y: Math.floor(index / 3) * 440 },
  }))
  const { edges } = routeTransitions(initial, transitions)
  return { initial, edges }
}
