import { useEffect, useRef, useState } from 'react'
import { useSession } from '../providers/workspace.js'
import type { Theme } from '../../types.js'
import type { Transition } from '../stores/playback.js'

export function useLiveFrame(active: string, theme: Theme, choices: Transition[], exit: () => void) {
  const {
    flow,
    store,
    actions: { player },
  } = useSession()
  const frame = useRef<HTMLIFrameElement>(null)
  // Review can change theme independently. Reloading the running document loses form values.
  const [run, setRun] = useState({ state: active, theme, reset: 0 })
  const [delayedState, setDelayedState] = useState<string>()
  const [rendered, setRendered] = useState<{ id: string; live: boolean }>()
  const src = new URL('stage.html', flow.base)
  src.search = new URLSearchParams({
    state: run.state,
    theme: run.theme,
    only: flow.beforeOnly ? 'before' : 'after',
    player: '1',
    reset: String(run.reset),
  }).toString()
  const origin = src.origin
  const ready = rendered?.id === active
  useEffect(() => {
    if (ready) return
    const timer = setTimeout(() => setDelayedState(active), 6000)
    return () => clearTimeout(timer)
  }, [ready, active, run])
  useEffect(() => {
    if (rendered && !ready)
      frame.current?.contentWindow?.postMessage({ type: 'player:render', id: active }, origin)
  }, [active, ready, rendered, origin])
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.origin !== origin) return
      const message = event.data
      if (message?.type === 'player:rendered') {
        setDelayedState(undefined)
        setRendered({ id: message.id, live: message.live })
      }
      if (store.getState().dialog !== 'run') return
      if (message?.type === 'player:escape') exit()
      if (message?.type === 'player:pause') player.pause(true)
      if (ready && message?.type === 'prototype:select-state') {
        const matches = choices.filter((edge) => edge.to === message.id)
        if (matches.length === 1) player.follow(matches[0])
        else player.pause(true)
      }
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [choices, exit, origin, player, ready, store])
  return {
    frame,
    src: src.href,
    ready,
    slow: delayedState === active && !ready,
    live: rendered?.live,
    restart: () => {
      setDelayedState(undefined)
      setRendered(undefined)
      setRun(({ reset }) => ({ state: flow.entry, theme, reset: reset + 1 }))
      player.start()
    },
  }
}
