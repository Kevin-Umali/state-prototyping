import { MarkerType, Position } from '@xyflow/react'
import type { Edge, XYPosition } from '@xyflow/react'
import type { CSSProperties } from 'react'

export interface TransitionSpec {
  id: string
  source: string
  target: string
  label?: string
}

export interface TransitionPort {
  id: string
  type: 'source' | 'target'
  position: Position
  order: number
  style?: CSSProperties
}

export type TransitionData = {
  offset: number
  sourcePort: TransitionPort
  targetPort: TransitionPort
  leaving?: boolean
}

export type TransitionEdge = Edge<TransitionData, 'transition'>

export interface RoutedTransitions {
  ports: Map<string, TransitionPort[]>
  edges: TransitionEdge[]
}

const { Left, Right, Top, Bottom } = Position
const stroke = (color: string) => ({
  markerEnd: { type: MarkerType.ArrowClosed, color, width: 18, height: 18, markerUnits: 'userSpaceOnUse' },
  style: { stroke: color, strokeWidth: 1.5 },
})

// The routes out of the current state show what can happen next.
export const markLeaving = (edges: readonly TransitionEdge[], active: string): TransitionEdge[] =>
  edges.map((edge) =>
    edge.source === active && edge.data
      ? { ...edge, ...stroke('var(--action)'), data: { ...edge.data, leaving: true } }
      : edge,
  )

// Keep return trips in the gap between rows when a branch rejoins its parent.
export const routeTransitions = (
  nodes: readonly { id: string; position: XYPosition }[],
  transitions: readonly TransitionSpec[],
): RoutedTransitions => {
  const positions = new Map(nodes.map((node) => [node.id, node.position]))
  const ports = new Map<string, TransitionPort[]>(nodes.map((node) => [node.id, []]))
  const lanes = new Map<number, number>()
  const edges: TransitionEdge[] = []

  for (const { source, target, label, id } of transitions) {
    const from = positions.get(source)
    const to = positions.get(target)
    if (!from || !to) continue
    const dx = to.x - from.x
    const dy = to.y - from.y
    let start = Right
    let end = Left
    let offset = 24
    if (dx <= 0 && dy !== 0) {
      start = dx === 0 ? (dy > 0 ? Bottom : Top) : Left
      end = dy > 0 ? Top : Bottom
    } else if (dx <= 0) {
      start = Top
      end = Top
      const lane = lanes.get(from.y) || 0
      offset = 64 + lane * 64
      lanes.set(from.y, lane + 1)
    }
    const sourcePort: TransitionPort = {
      id: id + '-out',
      type: 'source',
      position: start,
      order: start === Top ? to.x : dy,
    }
    const targetPort: TransitionPort = {
      id: id + '-in',
      type: 'target',
      position: end,
      order: end === Top ? from.x : -dy,
    }
    ports.get(source)?.push(sourcePort)
    ports.get(target)?.push(targetPort)
    edges.push({
      id,
      source,
      target,
      sourceHandle: sourcePort.id,
      targetHandle: targetPort.id,
      label,
      type: 'transition',
      data: { offset, sourcePort, targetPort },
      ...stroke('var(--connector)'),
    })
  }
  for (const handles of ports.values()) {
    for (const side of [Left, Right, Top, Bottom]) {
      const group = handles.filter((port) => port.position === side).sort((a, b) => a.order - b.order)
      const middle = group.findIndex((port) => port.order === 0)
      group.forEach((port, index) => {
        const fraction =
          middle === -1
            ? (index + 1) / (group.length + 1)
            : index <= middle
              ? (0.5 * (index + 1)) / (middle + 1)
              : 0.5 + (0.5 * (index - middle)) / (group.length - middle)
        port.style = { [side === Left || side === Right ? 'top' : 'left']: fraction * 100 + '%' }
      })
    }
  }
  return { ports, edges }
}

export const portsForNode = (id: string, edges: readonly TransitionEdge[]): TransitionPort[] =>
  edges.flatMap((edge) => [
    ...(edge.source === id && edge.data ? [edge.data.sourcePort] : []),
    ...(edge.target === id && edge.data ? [edge.data.targetPort] : []),
  ])
