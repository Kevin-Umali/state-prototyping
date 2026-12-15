import { useEffect } from 'react'
import type { State, Theme } from '../../../types.js'
import type { Mode, Panel } from '../../types/workspace.js'
import type { ChangeKind, Diff } from '../types.js'

interface ReviewSnapshot {
  flow: string
  state: string
  view: Mode
  width: number | 'fit'
  viewportWidth: number
  split: number
  theme: Theme
  panel: Panel
  filter: ChangeKind
  measurements?: Diff
  transitions: NonNullable<State['transitions']>
}

export function useReviewSnapshot(snapshot: ReviewSnapshot) {
  useEffect(() => {
    Object.assign(window, { reviewSnapshot: () => structuredClone(snapshot) })
    return () => {
      Reflect.deleteProperty(window, 'reviewSnapshot')
    }
  }, [snapshot])
}
