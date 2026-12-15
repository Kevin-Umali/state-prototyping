import { useCallback, useEffect, useRef } from 'react'
import { useSession } from '../providers/workspace.js'
import { SIDEBAR_BREAKPOINT } from '../constants/preview.js'
export function useSidebar() {
  const { store, actions } = useSession()
  const set = store.setState
  const input = useRef<HTMLInputElement>(null)
  const dismissPanels = useCallback(() => {
    if (innerWidth <= SIDEBAR_BREAKPOINT) set({ left: false })
  }, [set])
  useEffect(() => {
    const medium = matchMedia(`(max-width:${SIDEBAR_BREAKPOINT}px)`)
    const resize = () => set({ left: !medium.matches })
    const keys = (event: KeyboardEvent) => {
      if (store.getState().dialog || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === 'Escape') {
        dismissPanels()
        input.current?.blur()
        return
      }
      if (
        event.target instanceof HTMLElement &&
        event.target.closest('input,textarea,select,[contenteditable]')
      )
        return
      if (event.key === '/') {
        event.preventDefault()
        set({ left: true })
        requestAnimationFrame(() => input.current?.focus())
      }
      if (event.key === 'Enter') {
        const node =
          event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('.react-flow__node') : null
        if (node?.dataset.id || event.target === document.body) {
          event.preventDefault()
          actions.open(node?.dataset.id ?? store.getState().active)
        }
      }
    }
    medium.addEventListener('change', resize)
    window.addEventListener('keydown', keys)
    return () => {
      medium.removeEventListener('change', resize)
      window.removeEventListener('keydown', keys)
    }
  }, [store, set, actions, dismissPanels])

  return {
    input,
    dismissPanels,
    inspect: (id: string) => {
      actions.select(id)
      dismissPanels()
    },
    toggleLeft: () => set((model) => ({ left: !model.left })),
    filter: (search: string) => set({ search }),
  }
}
