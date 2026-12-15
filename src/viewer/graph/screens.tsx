import { ChatTextIcon } from '@phosphor-icons/react/dist/csr/ChatText'
import type { NodeTypes } from '@xyflow/react'
import { Ports } from './transitions.js'
import { withIconController, withScreenController } from './screens-controller.js'
import type { IconViewProps, ScreenViewProps } from './screens-controller.js'
import './screens.css'

const IconView = ({ symbol: Symbol, className }: IconViewProps) => (
  <span className={className}>
    <Symbol size={17} />
  </span>
)

export const Icon = withIconController(IconView)

const ScreenView = ({ state, className, handles, meta, noted, thumbnail }: ScreenViewProps) => (
  <div className={className}>
    <Ports handles={handles} />
    <div className="line">
      <Icon state={state} />
      <strong>{state.label}</strong>
      {noted && <ChatTextIcon size={14} />}
    </div>
    <div className="real-state-meta">{meta}</div>
    <div className="live-thumbnail" ref={thumbnail.element}>
      {thumbnail.visible && (
        <iframe title={thumbnail.title} src={thumbnail.source} tabIndex={-1} loading="lazy" inert />
      )}
      {!thumbnail.visible && <span>{state.label}</span>}
    </div>
    {state.description && <p className="real-description">{state.description}</p>}
  </div>
)

export const TYPES = { screen: withScreenController(ScreenView) } satisfies NodeTypes
