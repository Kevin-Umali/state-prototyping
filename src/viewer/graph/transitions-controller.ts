import { createElement } from 'react'
import type { ComponentType, CSSProperties, ReactNode } from 'react'
import { getSmoothStepPath, Position, useViewport } from '@xyflow/react'
import type { EdgeProps } from '@xyflow/react'
import type { TransitionEdge } from './transitions-routing.js'

export interface TransitionViewProps {
  id: string
  path: string
  markerEnd: string | undefined
  style: CSSProperties | undefined
  label: ReactNode
  title: string | undefined
  leaving: boolean
  labelStyle: CSSProperties
}

export const withTransitionController = (View: ComponentType<TransitionViewProps>) =>
  function Transition({ id, label, data, markerEnd, style, ...points }: EdgeProps<TransitionEdge>) {
    const { zoom } = useViewport()
    const [path, x, y] = getSmoothStepPath({
      ...points,
      offset: data?.offset ?? 24,
      borderRadius: 16,
    })
    const scale = Math.min(2.6, Math.max(0.8, 1 / zoom))
    return createElement(View, {
      id,
      path,
      markerEnd,
      style,
      label,
      title: typeof label === 'string' ? label : undefined,
      leaving: !!data?.leaving,
      labelStyle: {
        transform: 'translate(-50%,-50%) translate(' + x + 'px,' + y + 'px) scale(' + scale + ')',
        maxWidth:
          (points.sourcePosition === Position.Top
            ? Math.max(158, Math.abs(points.sourceX - points.targetX) - 48)
            : 158) / scale,
      },
    })
  }
