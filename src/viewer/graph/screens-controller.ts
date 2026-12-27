import { createElement, useEffect } from 'react'
import type { ComponentType } from 'react'
import { CircleIcon } from '@phosphor-icons/react/dist/csr/Circle'
import { CheckCircleIcon } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { SpinnerGapIcon } from '@phosphor-icons/react/dist/csr/SpinnerGap'
import { WarningCircleIcon } from '@phosphor-icons/react/dist/csr/WarningCircle'
import type { Icon as PhosphorIcon } from '@phosphor-icons/react'
import { useEdges, useStore, useUpdateNodeInternals } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import type { State, Theme } from '../../types.js'
import type { ScreenNode } from './screens-graph.js'
import { portsForNode } from './transitions-routing.js'
import type { TransitionEdge, TransitionPort } from './transitions-routing.js'

export interface IconProps {
  state: State
}

export interface IconViewProps {
  kind: string
  symbol: PhosphorIcon
  weight: 'fill' | 'regular'
  className: string
}

export interface ScreenViewProps {
  state: State
  className: string
  handles: TransitionPort[]
  start: boolean
  noted: boolean
  reviewed: boolean
  thumbnail: {
    visible: boolean
    title: string
    source: string
  }
}

const iconProps = (state: State): IconViewProps => {
  const kind = state.kind || ''
  const [symbol, color] = /error|fail|conflict/.test(kind)
    ? ([WarningCircleIcon, 'error'] as const)
    : /success|complete/.test(kind)
      ? ([CheckCircleIcon, 'success'] as const)
      : /load|pending|saving/.test(kind)
        ? ([SpinnerGapIcon, 'pending'] as const)
        : ([CircleIcon, 'idle'] as const)
  return { symbol, kind, weight: color === 'idle' ? 'fill' : 'regular', className: 'icon ' + color }
}

const frameURL = (base: string, beforeOnly: boolean, id: string, theme: Theme, reset: number): string => {
  const url = new URL((beforeOnly ? 'before' : 'after') + '/frame.html', base)
  url.search = new URLSearchParams({ state: id, theme, reset: String(reset) }).toString()
  return url.href
}

export const withIconController = (View: ComponentType<IconViewProps>) =>
  function Icon({ state }: IconProps) {
    return createElement(View, iconProps(state))
  }

export const withScreenController = (View: ComponentType<ScreenViewProps>) =>
  function Screen({ id, data }: NodeProps<ScreenNode>) {
    // Use the same transform as the canvas, including the first fit after measurement.
    const visible = useStore(({ nodeLookup, transform, width, height }) => {
      const node = nodeLookup.get(id)
      if (!node?.measured.width || !node.measured.height) return false
      const [left, top, zoom] = transform
      const { x, y } = node.internals.positionAbsolute
      const margin = 100
      return (
        left + x * zoom < width + margin &&
        top + y * zoom < height + margin &&
        left + (x + node.measured.width) * zoom > -margin &&
        top + (y + node.measured.height) * zoom > -margin
      )
    })
    const theme = data.theme
    const edges = useEdges<TransitionEdge>()
    const updateNodeInternals = useUpdateNodeInternals()
    useEffect(() => updateNodeInternals(id), [id, edges, updateNodeInternals])
    return createElement(View, {
      state: data.state,
      className: 'screen ' + (data.active ? 'active' : ''),
      handles: portsForNode(id, edges),
      start: data.start,
      noted: data.noted,
      reviewed: data.reviewed,
      thumbnail: {
        visible,
        title: data.state.label + ' preview',
        source: frameURL(data.base, data.beforeOnly, id, theme, 0),
      },
    })
  }
