import { createElement, useEffect, useRef, useState } from 'react'
import type { ComponentType, RefObject } from 'react'
import { CheckCircleIcon } from '@phosphor-icons/react/dist/csr/CheckCircle'
import { SpinnerGapIcon } from '@phosphor-icons/react/dist/csr/SpinnerGap'
import { StackIcon } from '@phosphor-icons/react/dist/csr/Stack'
import { WarningCircleIcon } from '@phosphor-icons/react/dist/csr/WarningCircle'
import type { Icon as PhosphorIcon } from '@phosphor-icons/react'
import { useEdges, useUpdateNodeInternals } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'
import type { State, Theme } from '../../types.js'
import type { ScreenNode } from './screens-graph.js'
import { portsForNode } from './transitions-routing.js'
import type { TransitionEdge, TransitionPort } from './transitions-routing.js'

export interface IconProps {
  state: State
}

export interface IconViewProps {
  symbol: PhosphorIcon
  className: string
}

export interface ScreenViewProps {
  state: State
  className: string
  handles: TransitionPort[]
  meta: string
  noted: boolean
  thumbnail: {
    element: RefObject<HTMLDivElement | null>
    visible: boolean
    title: string
    source: string
  }
}

const iconProps = (state: State): IconViewProps => {
  const kind = state.kind || ''
  const [symbol, color] = /error|fail|conflict/.test(kind)
    ? ([WarningCircleIcon, 'red'] as const)
    : /success|complete/.test(kind)
      ? ([CheckCircleIcon, 'green'] as const)
      : /load|pending|saving/.test(kind)
        ? ([SpinnerGapIcon, 'amber'] as const)
        : ([StackIcon, 'blue'] as const)
  return { symbol, className: 'icon ' + color }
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
    const element = useRef<HTMLDivElement>(null)
    const [visible, setVisible] = useState(false)
    const theme = data.theme
    const edges = useEdges<TransitionEdge>()
    const updateNodeInternals = useUpdateNodeInternals()
    useEffect(() => updateNodeInternals(id), [id, edges, updateNodeInternals])
    useEffect(() => {
      if (!globalThis.IntersectionObserver) {
        setVisible(true)
        return
      }
      const target = element.current
      if (!target) return
      const observer = new IntersectionObserver(([entry]) => setVisible(entry?.isIntersecting ?? false), {
        rootMargin: '100px',
      })
      observer.observe(target)
      return () => observer.disconnect()
    }, [])
    return createElement(View, {
      state: data.state,
      className: 'screen real-screen ' + (data.active ? 'active' : ''),
      handles: portsForNode(id, edges),
      meta: data.area + (data.state.kind ? ' · ' + data.state.kind : ''),
      noted: data.noted,
      thumbnail: {
        element,
        visible,
        title: data.state.label + ' preview',
        source: frameURL(data.base, data.beforeOnly, id, theme, 0),
      },
    })
  }
