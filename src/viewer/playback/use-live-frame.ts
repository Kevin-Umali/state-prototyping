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
  const [initial] = useState(active)
  const [reset, setReset] = useState(0)
  const [rendered, setRendered] = useState<{ id: string; live: boolean }>()
  const src = new URL('stage.html', flow.base)
  src.search = new URLSearchParams({
    state: reset ? flow.entry : initial,
    theme,
    only: flow.beforeOnly ? 'before' : 'after',
    player: '1',
    reset: String(reset),
  }).toString()
  const origin = src.origin
  const ready = rendered?.id === active
  useEffect(() => {
    if (rendered && !ready)
      frame.current?.contentWindow?.postMessage({ type: 'player:render', id: active }, origin)
  }, [active, ready, rendered, origin])
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.origin !== origin) return
      const message = event.data
      if (message?.type === 'player:rendered') setRendered({ id: message.id, live: message.live })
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
    live: rendered?.live,
    restart: () => {
      setRendered(undefined)
      setReset((id) => id + 1)
      player.start()
    },
  }
}
