import { playbackActions, type Playback } from './playback.js'
import { createStore } from 'zustand/vanilla'
import type { Feedback, Flow, Pin } from '../../types.js'
import { SIDEBAR_BREAKPOINT } from '../constants/preview.js'
import { applyTheme, initialTheme } from '../lib/theme.js'
import { readPreviewLocation } from '../lib/preview-url.js'
import { saveFeedback } from '../lib/feedback.js'
export function createWorkspace(flow: Flow, params: URLSearchParams) {
  return createStore(() => ({
    ...readPreviewLocation(flow, params),
    theme: initialTheme(),
    playback: null as Playback | null,
    search: '',
    left: innerWidth > SIDEBAR_BREAKPOINT,
    feedback: flow.feedback,
    savedNotes: flow.feedback.notes,
    pending: false,
    status: '',
    copy: 'Copy for agent',
    picking: false,
  }))
}
export type Workspace = ReturnType<typeof createWorkspace>
export type Model = ReturnType<Workspace['getState']>
export function actionsFor(flow: Flow, store: Workspace) {
  const { getState: get, setState: set } = store
  const player = playbackActions(flow, store)
  const select = (active: string) => {
    const current = get()
    if (current.playback) {
      const matches = flow.states
        .find((state) => state.id === current.active)
        ?.transitions?.filter((edge) => edge.to === active)
      if (matches?.length === 1) {
        player.follow(matches[0])
        return
      }
      if (active === current.active) return
    }
    set({ active, playback: null, status: '' })
  }
  const open = (active: string, annotate = false) => {
    if (get().active !== active) select(active)
    set({ dialog: 'preview', panel: annotate ? 'notes' : '', picking: annotate, status: '' })
  }
  const dismiss = () => {
    if (get().dialog === 'preview' && get().playback) set({ dialog: 'run', panel: '', picking: false })
    else player.stop()
  }
  const toggleTheme = () => {
    const theme = get().theme === 'light' ? 'dark' : 'light'
    applyTheme(theme)
    set({ theme })
  }
  const edit = (value: string) => {
    const { active, feedback } = get()
    set({
      feedback: {
        ...feedback,
        notes: { ...feedback.notes, [active]: value },
        reviewed: feedback.reviewed.filter((id) => id !== active),
      },
      status: 'Unsaved note',
    })
  }
  const save = async (changes: Partial<Feedback> = {}) => {
    const { pending, feedback } = get()
    if (pending) return false
    const data = { ...feedback, ...changes }
    set({ pending: true, status: 'Saving…' })
    try {
      const revision = await saveFeedback(flow.key, data)
      const current = get().feedback
      const edited = current.notes !== feedback.notes
      const updated = { ...current, ...changes, revision }
      if (edited) updated.reviewed = current.reviewed
      set({ feedback: updated, savedNotes: data.notes, status: edited ? 'Unsaved note' : 'Saved locally' })
      return true
    } catch (error) {
      set({ status: 'Not saved. ' + (error instanceof Error ? error.message : 'Try again.') })
      return false
    } finally {
      set({ pending: false })
    }
  }
  const pins = (annotations: Pin[]) =>
    save({ annotations, reviewed: get().feedback.reviewed.filter((id) => id !== get().active) })
  const review = () => {
    const {
      active,
      feedback: { reviewed },
    } = get()
    return save({
      reviewed: reviewed.includes(active) ? reviewed.filter((id) => id !== active) : [...reviewed, active],
    })
  }
  return { player, select, open, dismiss, toggleTheme, edit, save, pins, review }
}
export type Actions = ReturnType<typeof actionsFor>
