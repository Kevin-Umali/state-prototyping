import { useReviewSnapshot } from './use-review-snapshot.js'
import { useCallback, useMemo, useRef, useState } from 'react'
import { useStore } from 'zustand'
import { useSession } from '../../providers/workspace.js'
import { useElementWidth } from '../../hooks/use-element-width.js'
import { MODES, WIDTHS, SPLIT_GAP } from '../../constants/preview.js'
import type { Mode, Panel } from '../../types/workspace.js'
import type { ChangeKind } from '../types.js'
import { useStage } from './use-stage.js'
import { useCopyLink } from './use-copy-link.js'
import { groupStates } from '../../lib/group-states.js'
import { notedStates, reviewedStates } from '../../lib/feedback.js'
export function useReview(close: () => void) {
  const { flow, actions, store } = useSession()
  const model = useStore(store)
  const { picking, panel, theme, view, width, feedback, pending, active, status } = model
  const index = flow.states.findIndex((item) => item.id === active)
  const state = flow.states[index]
  const note = {
    label: state.label,
    note: feedback.notes[active] ?? '',
    edit: actions.edit,
    save: () => actions.save(),
    pending,
    status:
      status || ((feedback.notes[active] ?? '') !== (model.savedNotes[active] ?? '') ? 'Unsaved note' : ''),
  }
  const set = store.setState
  const divider = useRef<HTMLInputElement>(null)
  const [filter, setFilter] = useState<ChangeKind>('changes')
  const { frame, url, post, reset, diff } = useStage(active, theme, view)
  const { size, viewport } = useElementWidth()
  const { copied, copyLink } = useCopyLink()
  useReviewSnapshot({
    flow: flow.key,
    state: state.id,
    view,
    width: width || 'fit',
    viewportWidth: size,
    split: model.split,
    theme,
    panel,
    filter,
    measurements: diff,
    transitions: state.transitions ?? [],
  })
  const setPicking = useCallback((picking: boolean) => set({ picking, panel: 'notes' }), [set])
  const toggle = (value: Panel) => set({ picking: false, panel: panel === value ? '' : value })

  const previous = flow.states[index - 1],
    next = flow.states[index + 1]
  const { reviewed } = feedback
  // Start after the current state, then wrap. A running flow follows its own path instead.
  const remaining = [...flow.states.slice(index + 1), ...flow.states.slice(0, index)].filter(
    (item) => !reviewed.includes(item.id),
  )
  const groups = useMemo(() => groupStates(flow, model.search), [flow, model.search])
  const noted = useMemo(() => notedStates(feedback), [feedback])
  const noteCount =
    feedback.annotations.filter((pin) => pin.state === active).length + (note.note.trim() ? 1 : 0)
  const split = view === 'split'
  const count = diff ? diff.changes.length + (diff.added?.length || 0) + (diff.removed?.length || 0) : 0
  const total = width ? (split ? width * 2 + SPLIT_GAP : width) : size
  const drag = (percent: number) => {
    divider.current?.parentElement?.style.setProperty('--position', percent + '%')
    post({ type: 'review:view', view: 'slider', percent })
  }

  const notes = () => toggle('notes')
  const changes = () => toggle('changes')
  return {
    toolbar: {
      flowTitle: flow.title,
      stateLabel: state.label,
      close,
      theme,
      themeToggle: actions.toggleTheme,
      view,
      modes: flow.comparison ? MODES : [],
      changeMode: (view: Mode) => set({ view }),
      width,
      widths: WIDTHS,
      resize: (width: number) => set({ width }),
      copyLink,
      copied,
      picking,
      annotate: () => setPicking(!picking),
    },
    journey: {
      groups,
      areaCount: flow.areas.length,
      states: flow.states.map((item) => item.id),
      active,
      reviewed: reviewedStates(flow, feedback),
      noted,
      search: model.search,
      filter: (search: string) => set({ search }),
      select: actions.select,
    },
    stage: {
      frame,
      url,
      viewport,
      view,
      split: model.split,
      divider,
      drag,
      commit: (split: number) => set({ split }),
      previewWidth: total ? Math.round(split ? (total - SPLIT_GAP) / 2 : total) : 0,
      stageWidth: width ? total : '100%',
    },
    panel: {
      active,
      panel,
      notes,
      changes,
      count,
      note,
      comparison: {
        diff,
        count,
        filter,
        setFilter,
        highlight: (kind: ChangeKind, index: number) => post({ type: 'review:highlight', kind, index }),
      },
      pins: {
        frame,
        id: state.id,
        source: url,
        annotations: feedback.annotations,
        onPins: actions.pins,
        theme,
        picking,
        setPicking,
        pending,
        owner: state.owner,
      },
    },
    dock: {
      tracking: flow.tracking,
      follow: actions.player.follow,
      playback: model.playback,
      back: () => actions.player.rewind((model.playback?.path.length ?? 0) - 1),
      stateCount: flow.states.length,
      select: actions.select,
      previous,
      next,
      index,
      reset,
      transitions: state.transitions ?? [],
      notes,
      changes,
      panel,
      count,
      pending,
      review: actions.review,
      reviewed: reviewed.includes(active),
      upNext: model.playback ? undefined : remaining[0],
      noteCount,
      picking,
    },
  }
}
export type ReviewProps = ReturnType<typeof useReview>
