import { useRef, useState, useCallback, useEffect } from 'react'
import { useSession } from '../../providers/workspace.js'
import type { Mode } from '../../types/workspace.js'
import type { Theme } from '../../../types.js'
import type { Diff } from '../types.js'
export function useStage(stateId: string, theme: Theme, view: Mode) {
  const { flow, store, actions } = useSession()
  const set = store.setState
  const frame = useRef<HTMLIFrameElement>(null)
  const [result, update] = useState<{ url: string; diff: Diff }>()
  const [reset, reload] = useState(0)
  const source = new URL('stage.html', flow.base)
  source.search = new URLSearchParams({
    state: stateId,
    theme,
    reset: String(reset),
    paired: flow.comparison ? '1' : '0',
    track: flow.tracking ? '1' : '0',
    only: flow.beforeOnly ? 'before' : 'after',
  }).toString()
  const url = source.href
  const origin = source.origin
  const post = useCallback(
    (message: object) => frame.current?.contentWindow?.postMessage(message, origin),
    [origin],
  )
  const sync = useCallback(() => {
    const { view, split } = store.getState()
    post({ type: 'review:view', view, percent: split })
  }, [store, post])
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.origin !== origin) return
      const data = event.data
      if (data?.type === 'prototype:ready') sync()
      if (data?.type === 'review:reveal' && (data.side === 'before' || data.side === 'after'))
        set({ view: data.side })
      if (data?.type === 'review:diff' && data.state === stateId) update({ url, diff: data })
      if (data?.type === 'prototype:select-state' && flow.states.some((item) => item.id === data.id))
        actions.select(data.id)
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [origin, flow, actions, sync, stateId, set, url])
  useEffect(() => {
    sync()
  }, [sync, view])

  return {
    frame,
    url,
    post,
    reset: () => reload((current) => current + 1),
    diff: result?.url === url ? result.diff : undefined,
  }
}
