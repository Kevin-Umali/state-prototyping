import type { ReviewProps } from '../hooks/use-review.js'
import {
  GitDiffIcon,
  ArrowRightIcon,
  CaretLeftIcon,
  CaretRightIcon,
  ChatTextIcon,
  CheckIcon,
  ArrowCounterClockwiseIcon,
} from '../../icons.js'
import { Tool } from '../../components/common.js'
import { Button } from '@ui-sdk/react/button'
type Props = ReviewProps['dock']
export const Dock = (props: Props) => (
  <footer className="studio-dock">
    <div className="steps">
      <Tool
        label="Previous state"
        icon={CaretLeftIcon}
        disabled={props.playback ? !props.playback.path.length : !props.previous}
        onClick={props.playback ? props.back : () => props.select(props.previous.id)}
      />
      {props.playback ? (
        <span>Step {props.playback.path.length + 1}</span>
      ) : (
        <>
          <span>
            {props.index + 1} of {props.stateCount}
          </span>
          <Tool
            label="Next state"
            icon={CaretRightIcon}
            disabled={!props.next}
            onClick={() => props.select(props.next.id)}
          />
        </>
      )}
    </div>
    <div className="branches">
      <Tool label="Reset state" icon={ArrowCounterClockwiseIcon} onClick={props.reset} />
      {props.transitions.map(({ action, to }) => (
        <Button
          key={action + to}
          aria-label={'Follow ' + action}
          onClick={() => props.follow({ action, to })}
        >
          {action}
          <ArrowRightIcon />
        </Button>
      ))}
    </div>
    <div className="review-actions">
      {props.tracking && (
        <Button aria-label="Changes" aria-pressed={props.panel === 'changes'} onClick={props.changes}>
          <GitDiffIcon size={17} />
          <span>Changes</span>
          {props.count || ''}
        </Button>
      )}
      <Button aria-label="Toggle Notes" aria-pressed={props.panel === 'notes'} onClick={props.notes}>
        <ChatTextIcon size={17} />
        <span>Notes</span>
        {props.noteCount || ''}
      </Button>
      <Button
        className={props.reviewed ? 'done' : props.picking ? 'border' : 'primary'}
        disabled={props.pending}
        aria-label={props.reviewed ? 'Reviewed, mark as unreviewed' : 'Mark reviewed'}
        aria-pressed={props.reviewed}
        data-agent-confirm="Change the review status of this state?"
        onClick={props.review}
      >
        <CheckIcon size={15} weight="bold" />
        {props.reviewed ? 'Reviewed' : 'Mark reviewed'}
      </Button>
      {props.reviewed && props.upNext && (
        <Button
          className="primary up-next"
          aria-label={'Next: ' + props.upNext.label}
          onClick={() => props.select(props.upNext!.id)}
        >
          Next<span>: {props.upNext.label}</span>
          <ArrowRightIcon size={15} />
        </Button>
      )}
    </div>
  </footer>
)
