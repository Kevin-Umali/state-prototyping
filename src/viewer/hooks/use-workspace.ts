import { useEffect, useMemo } from 'react'
import { useStore } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { useSession } from '../providers/workspace.js'
import { useCanvas } from '../graph/use-canvas.js'
import { useSidebar } from './use-sidebar.js'
import { useDialog } from './use-dialog.js'
import { groupStates } from '../lib/group-states.js'
import { agentNotes, notedStates, reviewedStates } from '../lib/feedback.js'
export function useWorkspace() {
  const { flow, project, store, actions } = useSession()
  const set = store.setState
  const unsaved = useStore(
    store,
    ({ feedback, savedNotes, pending }) =>
      pending || Object.keys(feedback.notes).some((id) => feedback.notes[id] !== (savedNotes[id] ?? '')),
  )
  useEffect(() => {
    if (!unsaved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])
  const model = useStore(
    store,
    useShallow(({ active, dialog, view, width, split, panel, theme, left, search, copy, feedback }) => ({
      active,
      dialog,
      view,
      width,
      split,
      panel,
      theme,
      left,
      search,
      copy,
      feedback,
    })),
  )
  const { active, theme, search, feedback, dialog } = model
  const noted = useMemo(() => notedStates(feedback), [feedback])
  const groups = useMemo(() => groupStates(flow, search), [flow, search])
  const canvas = useCanvas(active, theme, noted, feedback.reviewed)
  const sidebar = useSidebar()
  const modal = useDialog(model)
  const state = flow.states.find((item) => item.id === active)!
  const summary = dialog === 'notes' ? agentNotes(flow, feedback) : ''
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summary)
      set({ copy: 'Copied' })
    } catch {
      set({ copy: 'Select and copy the text above' })
    }
  }

  const { inspect, input, filter, dismissPanels, toggleLeft } = sidebar
  const { close, ...graph } = canvas
  return {
    project,
    flow,
    state,
    dialog,
    left: model.left,
    theme,
    copyLabel: model.copy,
    toggleTheme: actions.toggleTheme,
    noteCount: noted.size,
    unsaved,
    ...modal,
    close,
    summary,
    copy,
    toggleLeft,
    notes: () => {
      actions.player.pause(true)
      set({ dialog: 'notes', copy: 'Copy for agent' })
    },
    expand: () => actions.open(active),
    sidebar: {
      groups,
      active,
      search,
      reviewed: reviewedStates(flow, feedback),
      areaCount: flow.areas.length,
      states: flow.states.map((item) => item.id),
      noted,
      input,
      filter,
      select: (id: string) => {
        inspect(id)
        graph.focus(id, true)
      },
    },
    canvas: {
      ...graph,
      flow,
      active,
      open: actions.open,
      inspect,
      dismissPanels,
    },
  }
}
export type WorkspaceProps = ReturnType<typeof useWorkspace>
