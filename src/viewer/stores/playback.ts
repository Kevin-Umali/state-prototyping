import type { Flow, State } from '../../types.js'
import type { Workspace } from './workspace.js'

export type Transition = NonNullable<State['transitions']>[number]
export interface Playback {
  path: Array<Transition & { from: string }>
  result?: { state: string; index: number }
  autoplay: boolean
  paused: boolean
}

export function playbackActions(flow: Flow, store: Workspace) {
  const { getState: get, setState: set } = store
  const start = () =>
    set({
      dialog: 'run',
      active: flow.entry,
      playback: { path: [], paused: false, autoplay: false },
      status: '',
    })
  const stop = () => set({ dialog: '', playback: null, picking: false, panel: '' })
  const pause = (paused: boolean) => {
    const { playback } = get()
    if (playback) set({ playback: { ...playback, paused, autoplay: !paused } })
  }
  const chooseResult = (state: string, index: number) => {
    const { playback } = get()
    if (playback) set({ playback: { ...playback, result: { state, index } } })
  }
  const rewind = (index: number) => {
    const { playback } = get()
    if (!playback || index < 0 || index > playback.path.length) return
    const path = playback.path.slice(0, index)
    set({
      active: path.at(-1)?.to ?? flow.entry,
      playback: { path, paused: true, autoplay: false },
      status: '',
    })
  }
  const follow = ({ action, to }: Transition, automatic = false) => {
    const { active, playback } = get()
    const source = flow.states.find((state) => state.id === active)
    if (!source?.transitions?.some((edge) => edge.to === to && edge.action === action)) return
    if (!playback) {
      set({ active: to, status: '' })
      return
    }
    const repeated = to === flow.entry || playback.path.some((step) => step.to === to)
    const path = [...playback.path, { from: active, action, to }]
    set({
      active: to,
      status: '',
      playback: {
        path,
        result: playback.result?.state === active ? undefined : playback.result,
        paused: automatic && repeated,
        autoplay: automatic && playback.autoplay && !repeated,
      },
    })
  }
  return { start, stop, pause, rewind, follow, chooseResult }
}
