import { BaseEdge, EdgeLabelRenderer, Handle } from '@xyflow/react'
import type { EdgeTypes } from '@xyflow/react'
import { withTransitionController } from './transitions-controller.js'
import type { TransitionViewProps } from './transitions-controller.js'
import type { TransitionPort } from './transitions-routing.js'

export interface PortsProps {
  handles?: readonly TransitionPort[]
}

export const Ports = ({ handles = [] }: PortsProps) =>
  handles.map(({ id, type, position, style }) => (
    <Handle key={id} id={id} type={type} position={position} style={style} />
  ))

const TransitionView = ({
  id,
  path,
  markerEnd,
  style,
  label,
  title,
  leaving,
  labelStyle,
}: TransitionViewProps) => (
  <>
    <BaseEdge id={id} path={path} markerEnd={markerEnd} style={style} />
    <EdgeLabelRenderer>
      <span className={'transition-label' + (leaving ? ' leaving' : '')} title={title} style={labelStyle}>
        {label}
      </span>
    </EdgeLabelRenderer>
  </>
)

export const EDGE_TYPES = {
  transition: withTransitionController(TransitionView),
} satisfies EdgeTypes

export { routeTransitions } from './transitions-routing.js'
export type {
  TransitionData,
  TransitionEdge,
  TransitionPort,
  TransitionSpec,
  RoutedTransitions,
} from './transitions-routing.js'
