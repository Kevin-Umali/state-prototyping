import { Textarea } from '@ui-sdk/react/textarea'
import { Button } from '@ui-sdk/react/button'
import { createPinsController } from '../hooks/use-pins.js'
import { describe } from '../lib/describe-element.js'
import type { PinsViewProps } from '../hooks/use-pins.js'

export type { PinsProps } from '../hooks/use-pins.js'

const PinsView = ({
  pending,
  showComposer,
  selectionId,
  selection,
  selector,
  editor,
  comment,
  onCommentChange,
  editorDisabled,
  saveDisabled,
  cancelDisabled,
  onSave,
  onCancel,
  pins,
}: PinsViewProps) => (
  <div className="pins" aria-busy={pending}>
    {showComposer && (
      <div className="composer">
        <code id={selectionId} title={selector} aria-live="polite">
          {selection}
        </code>
        {selector && (
          <>
            <Textarea
              ref={editor}
              value={comment}
              disabled={editorDisabled}
              aria-label="Annotation"
              aria-describedby={selectionId}
              onValueChange={onCommentChange}
              placeholder="What should change here?"
            />
            <div className="line">
              <Button
                type="button"
                className="primary"
                disabled={saveDisabled}
                data-agent-confirm="Save this annotation?"
                onClick={onSave}
              >
                Save annotation
              </Button>
              <Button type="button" disabled={cancelDisabled} onClick={onCancel}>
                Cancel
              </Button>
            </div>
          </>
        )}
      </div>
    )}
    {pins.map((pin) => (
      <div key={pin.id}>
        <strong>{pin.comment}</strong>
        <p>{pin.metadata}</p>
        <div className="line">
          <Button type="button" className="border" title={pin.selector} onClick={pin.onLocate}>
            Locate {describe(pin.label).type.toLowerCase()}
          </Button>
          <Button
            type="button"
            disabled={pending}
            aria-label={pin.resolveLabel}
            data-agent-confirm="Resolve this annotation and remove it from saved notes?"
            onClick={(_, details) => pin.onResolve(details.source === 'agent')}
          >
            Resolve
          </Button>
        </div>
      </div>
    ))}
  </div>
)

export const Pins = createPinsController(PinsView)
