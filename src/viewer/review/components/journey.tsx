import type { ReviewProps } from '../hooks/use-review.js'
import { CheckCircleIcon } from '../../icons.js'
import { Button } from '@ui-sdk/react/button'
type Props = ReviewProps['journey']
export const Journey = (props: Props) => (
  <nav className="sequence" aria-label="Journey states">
    <div className="sequence-title">
      Journey{' '}
      <span>
        {props.reviewedIds.length} / {props.states.length} reviewed
      </span>
    </div>
    {props.states.map((state, index) => (
      <Button
        key={state.id}
        aria-label={'View ' + state.label}
        aria-current={state.id === props.active ? 'step' : undefined}
        onClick={() => props.select(state.id)}
      >
        <span className="milestone">
          {props.reviewedIds.includes(state.id) ? (
            <CheckCircleIcon size={18} weight="fill" aria-label="Reviewed" />
          ) : (
            index + 1
          )}
        </span>
        {state.label}
      </Button>
    ))}
  </nav>
)
