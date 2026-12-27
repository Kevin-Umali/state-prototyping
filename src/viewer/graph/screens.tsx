import { ChatTextIcon, CheckIcon } from '../icons.js'
import type { NodeTypes } from '@xyflow/react'
import { Ports } from './transitions.js'
import { withIconController, withScreenController } from './screens-controller.js'
import type { IconViewProps, ScreenViewProps } from './screens-controller.js'
import './screens.css'

const IconView = ({ symbol: Symbol, weight, kind, className }: IconViewProps) => (
  <span className={className} title={kind || undefined}>
    <Symbol size="1.25em" weight={weight} />
  </span>
)

export const Icon = withIconController(IconView)

const ScreenView = ({ state, className, handles, start, noted, reviewed, thumbnail }: ScreenViewProps) => (
  <div className={className}>
    <Ports handles={handles} />
    {start && <span className="screen-start">Start</span>}
    <div className="screen-head">
      <div className="screen-title">
        <Icon state={state} />
        <strong>{state.label}</strong>
        {noted && <ChatTextIcon role="img" aria-label="Has notes" />}
        {reviewed && <CheckIcon weight="bold" role="img" aria-label="Reviewed" />}
      </div>
      {state.description && <p>{state.description}</p>}
    </div>
    <div className="live-thumbnail">
      {thumbnail.visible && <iframe title={thumbnail.title} src={thumbnail.source} tabIndex={-1} inert />}
      {!thumbnail.visible && <span>{state.label}</span>}
    </div>
  </div>
)

export const TYPES = { screen: withScreenController(ScreenView) } satisfies NodeTypes
