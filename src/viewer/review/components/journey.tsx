import type { ReviewProps } from '../hooks/use-review.js'
import { StateList } from '../../components/state-list.js'

export const Journey = (props: ReviewProps['journey']) => (
  <nav className="states" aria-label="Journey states">
    <StateList verb="View" {...props} />
  </nav>
)
