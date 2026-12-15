import { useCallback, useEffect, useMemo, useState } from 'react'
import { useStore } from 'zustand'
import { useSession } from '../providers/workspace.js'
import { useLiveFrame } from './use-live-frame.js'

import { nextResult } from './next-result.js'
const STEP_MS = 2200
export function usePlayback() {
  const { store, flow, actions } = useSession()
  const playback = useStore(store, (state) => state.playback)
  const visible = useStore(store, (state) => state.dialog === 'run')
  const active = useStore(store, (state) => state.active)
  const theme = useStore(store, (state) => state.theme)
  const { player } = actions
  const [full, setFull] = useState(false)
  const exit = useCallback(() => (full ? setFull(false) : player.stop()), [full, player])
  const states = useMemo(() => new Map(flow.states.map((state) => [state.id, state])), [flow])
  const state = states.get(active)!
  const choices = useMemo(() => state.transitions ?? [], [state])
  const preview = useLiveFrame(active, theme, choices, exit)
  const timed = choices.find((edge) => edge.afterMs !== undefined)
  const branch = useMemo(() => nextResult(states, state), [states, state])
  const selected =
    branch && playback?.result?.state === branch.id ? playback.result.index : branch?.defaultIndex
  const result = useMemo(
    () => (branch && selected !== undefined ? { ...branch, selected } : undefined),
    [branch, selected],
  )
  const [choosing, setChoosing] = useState(false)
  const override = result?.id === active ? choices[result.selected] : undefined
  const next = override ?? timed ?? (choices.length === 1 ? choices[0] : undefined)
  const repeat = next && (next.to === flow.entry || playback?.path.some((step) => step.to === next.to))
  const playing =
    visible &&
    !choosing &&
    !!playback &&
    !playback.paused &&
    !!next &&
    (!!timed || (playback.autoplay && !repeat))
  const delay = timed?.afterMs ?? STEP_MS
  useEffect(() => {
    if (!playing || !preview.ready || !next) return
    const timer = setTimeout(() => {
      const current = store.getState()
      if (
        current.playback === playback &&
        current.dialog === 'run' &&
        !document.hidden &&
        !document.querySelector('.run-menu:popover-open')
      )
        player.follow(next, true)
    }, delay)
    return () => clearTimeout(timer)
  }, [playing, preview.ready, next, delay, store, playback, player])
  useEffect(() => {
    const onHidden = () => {
      if (document.hidden) player.pause(true)
    }
    document.addEventListener('visibilitychange', onHidden)
    return () => document.removeEventListener('visibilitychange', onHidden)
  }, [player])
  const status = !choices.length
    ? 'End of flow'
    : playback?.paused
      ? 'Paused'
      : playing
        ? timed
          ? 'Waiting for result'
          : 'Playing'
        : choices.length > 1
          ? 'Choose a path'
          : repeat
            ? 'Repeat step?'
            : 'Interactive'
  useEffect(() => {
    if (!playback || !visible) return
    Object.assign(window, {
      flowSnapshot: () =>
        structuredClone({
          flow: flow.key,
          state: active,
          entry: flow.entry,
          status,
          path: playback.path,
          choices,
          result,
          full,
          ready: preview.ready,
          slow: preview.slow,
          live: preview.live,
        }),
    })
    return () => {
      Reflect.deleteProperty(window, 'flowSnapshot')
    }
  }, [
    active,
    choices,
    flow,
    playback,
    status,
    full,
    preview.ready,
    preview.slow,
    preview.live,
    result,
    visible,
  ])
  return {
    player: playback
      ? {
          ...preview,
          visible,
          result,
          chooseResult: player.chooseResult,
          onMenuToggle: () => setChoosing(!!document.querySelector('.run-menu:popover-open')),
          full,
          exit,
          enter: () => setFull(true),
          title: flow.title,
          expand: () => actions.open(active),
          status,
          playing,
          canPlay: !!timed || (!!next && !repeat),
          stepMs: delay,
          entry: states.get(flow.entry)!.label,
          steps: playback.path.map((step) => ({ ...step, label: states.get(step.to)!.label })),
          current: state.label,
          choices: choices.map((edge) => ({ ...edge, label: states.get(edge.to)!.label })),
          rewind: player.rewind,
          back: () => player.rewind(playback.path.length - 1),
          toggle: () => player.pause(playing),

          follow: player.follow,
          stop: player.stop,
        }
      : null,
  }
}
export type PlayerProps = NonNullable<ReturnType<typeof usePlayback>['player']>
