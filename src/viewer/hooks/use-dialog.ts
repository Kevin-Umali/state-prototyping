import { useEffect, useRef } from 'react'
import { previewUrl, type PreviewLocation } from '../lib/preview-url.js'
export function useDialog({ active, dialog, view, width, split, panel }: PreviewLocation) {
  const trigger = useRef<HTMLElement | null>(null)
  const expandButton = useRef<HTMLButtonElement>(null)
  const modal = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    history.replaceState(null, '', previewUrl(location.href, { active, dialog, view, width, split, panel }))
  }, [active, dialog, view, width, split, panel])
  useEffect(() => {
    if (dialog) {
      if (!modal.current?.open) {
        trigger.current =
          dialog === 'run'
            ? document.querySelector<HTMLButtonElement>('.tools .primary')
            : document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null
        modal.current?.showModal()
      } else
        modal.current
          .querySelector<HTMLButtonElement>('button:not(:disabled):not([hidden] *)')
          ?.focus({ preventScroll: true })
    } else if (modal.current?.open) {
      modal.current.close()
      if (document.activeElement === document.body) {
        const target = trigger.current
        if (target && target !== document.body && target.isConnected) target.focus({ preventScroll: true })
        else expandButton.current?.focus({ preventScroll: true })
      }
    }
  }, [dialog])

  return { expandButton, modal }
}
