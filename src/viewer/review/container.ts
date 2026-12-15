import { createElement } from 'react'
import { useReview } from './hooks/use-review.js'
import { ReviewStudio } from './review.js'
export function Review({ close }: { close: () => void }) {
  return createElement(ReviewStudio, useReview(close))
}
