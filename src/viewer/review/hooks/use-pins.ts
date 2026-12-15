import { createElement, useEffect, useId, useRef, useState } from 'react'
import type { ComponentType, ReactElement, RefObject } from 'react'
import type { Pin, Theme } from '../../../types.js'

export interface PinsProps {
  frame: RefObject<HTMLIFrameElement | null>
  id: string
  source: string
  annotations: Pin[]
  onPins: (pins: Pin[]) => Promise<boolean>
  theme: Theme
  picking?: boolean
  setPicking?: (picking: boolean) => void
  pending?: boolean
  owner?: string
}

interface PinView {
  id: string
  comment: string
  selector: string
  label: string
  metadata: string
  resolveLabel: string
  onLocate: () => void
  onResolve: (confirmed: boolean) => Promise<void>
}

export interface PinsViewProps {
  pending: boolean
  showComposer: boolean
  selectionId: string
  selection: string
  selector: string | undefined
  editor: RefObject<HTMLTextAreaElement | null>
  comment: string
  onCommentChange: (value: string) => void
  editorDisabled: boolean
  saveDisabled: boolean
  cancelDisabled: boolean
  onSave: () => Promise<void>
  onCancel: () => void
  pins: PinView[]
}

type Target = Pick<Pin, 'selector' | 'label' | 'width' | 'side' | 'theme'>
type FrameMessage =
  | { type: 'prototype:annotate'; active: boolean }
  | { type: 'prototype:locate'; selector: string; side: NonNullable<Pin['side']> }

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export const usePins = ({
  frame,
  id,
  source,
  annotations,
  onPins,
  theme,
  picking = false,
  setPicking,
  pending = false,
  owner,
}: PinsProps): PinsViewProps => {
  const [target, setTarget] = useState<Target | null>(null)
  const [comment, write] = useState('')
  const editor = useRef<HTMLTextAreaElement>(null)
  const selectionId = useId()
  const origin = new URL(source).origin
  const post = (message: FrameMessage) => frame.current?.contentWindow?.postMessage(message, origin)

  useEffect(() => {
    let focusRequest: number | undefined
    const sync = () => {
      frame.current?.contentWindow?.postMessage({ type: 'prototype:annotate', active: picking }, origin)
    }
    const receive = (event: MessageEvent<unknown>) => {
      const currentFrame = frame.current
      if (
        !currentFrame?.contentWindow ||
        event.origin !== origin ||
        event.source !== currentFrame.contentWindow
      )
        return
      const message = event.data
      if (!isRecord(message)) return
      if (message.type === 'prototype:ready') sync()
      if (message.type === 'prototype:cancel') setPicking?.(false)
      if (
        message.type !== 'prototype:target' ||
        !picking ||
        (message.state !== undefined &&
          message.state !== null &&
          message.state !== '' &&
          message.state !== id) ||
        typeof message.selector !== 'string' ||
        typeof message.label !== 'string'
      )
        return

      const targetSide = message.side === 'before' || message.side === 'after' ? message.side : undefined
      setTarget({
        selector: message.selector,
        label: message.label,
        width:
          typeof message.width === 'number' && Number.isFinite(message.width) && message.width > 0
            ? message.width
            : currentFrame.clientWidth,
        ...(targetSide === undefined ? {} : { side: targetSide }),
        theme: message.theme === 'light' || message.theme === 'dark' ? message.theme : theme,
      })
      if (focusRequest !== undefined) cancelAnimationFrame(focusRequest)
      focusRequest = requestAnimationFrame(() => editor.current?.focus({ preventScroll: true }))
    }
    window.addEventListener('message', receive)
    sync()
    return () => {
      window.removeEventListener('message', receive)
      if (focusRequest !== undefined) cancelAnimationFrame(focusRequest)
    }
  }, [frame, origin, source, picking, id, theme, setPicking])

  const clear = () => {
    write('')
    setTarget(null)
    post({ type: 'prototype:annotate', active: picking })
  }
  const add = async () => {
    const text = comment.trim()
    if (pending || !target || !text) return
    const pin: Pin = {
      ...target,
      id: crypto.randomUUID(),
      state: id,
      comment: text,
      ...(owner === undefined ? {} : { owner }),
    }
    if (await onPins([...annotations, pin])) clear()
  }

  return {
    pending,
    showComposer: picking || target !== null,
    selectionId,
    selection: target
      ? `${target.side || 'after'} · ${target.selector}`
      : 'Select an element in the preview.',
    selector: target?.selector,
    editor,
    comment,
    onCommentChange: write,
    editorDisabled: pending || !target,
    saveDisabled: pending || !target || !comment.trim(),
    cancelDisabled: pending || !target,
    onSave: add,
    onCancel: clear,
    pins: annotations
      .filter((pin) => pin.state === id)
      .map((pin) => ({
        id: pin.id,
        comment: pin.comment,
        selector: pin.selector,
        label: pin.label,
        metadata: `${pin.side === 'before' ? 'Before' : 'After'} · ${pin.width}px · ${pin.theme}`,
        resolveLabel: `Resolve annotation on ${pin.label}: ${pin.comment}`,
        onLocate: () => post({ type: 'prototype:locate', selector: pin.selector, side: pin.side || 'after' }),
        onResolve: async (confirmed) => {
          if (pending) return
          if (!confirmed && !window.confirm('Resolve this annotation and remove it from saved notes?')) return
          await onPins(annotations.filter((item) => item.id !== pin.id))
        },
      })),
  }
}

export const createPinsController = (View: ComponentType<PinsViewProps>) =>
  function Pins(props: PinsProps): ReactElement {
    return createElement(View, usePins(props))
  }
