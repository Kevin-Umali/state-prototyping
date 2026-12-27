import { useState } from 'react'
import type { CatalogItem } from '../../types.js'
import { initialTheme, applyTheme } from '../lib/theme.js'
import { reviewedStates } from '../lib/feedback.js'
const heading = (value: string) =>
  value.replaceAll('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
export function useLibrary(catalog: CatalogItem[], params: URLSearchParams, project: string) {
  const [theme, set] = useState(initialTheme)
  const [search, filter] = useState('')
  const folder = params.get('folder') || ''
  const query = search.trim().toLowerCase()
  const toggle = () => {
    const next = theme === 'light' ? 'dark' : 'light'
    applyTheme(next)
    set(next)
  }
  const scope = catalog.filter((item) => !folder || item.folder === folder)
  const journeys = scope
    .filter((item) => (item.folder + ' ' + item.title).toLowerCase().includes(query))
    .map((item) => {
      const row = { folder: item.folder, title: item.title, url: '/?flow=' + encodeURIComponent(item.key) }
      if (item.error !== undefined) return { ...row, error: item.error }
      const { notes, annotations } = item.feedback
      return {
        ...row,
        locked: item.lockedAreas.length > 0,
        states: item.states.map((state) => state.id),
        reviewed: reviewedStates(item, item.feedback),
        comments: Object.values(notes).filter((text) => text.trim()).length + annotations.length,
        kind: item.beforeOnly ? 'Before only' : item.comparison ? 'Before and After' : 'After only',
      }
    })
  // Folders keep catalog order. Journeys outside a folder close the page.
  const names = [...new Set(journeys.map((item) => item.folder))].sort((a, b) => Number(!a) - Number(!b))
  const sections = names.map((name) => ({
    folder: name,
    title: folder ? '' : name ? heading(name) : names.length > 1 ? 'Other journeys' : '',
    journeys: journeys.filter((item) => item.folder === name),
  }))
  const flows = scope.filter((item) => item.error === undefined)
  const total = flows.reduce((sum, item) => sum + item.states.length, 0)
  const left = total - flows.reduce((sum, item) => sum + reviewedStates(item, item.feedback).length, 0)
  return {
    project,
    theme,
    toggle,
    folder,
    title: folder ? heading(folder) : 'Prototypes',
    summary: !total ? '' : left ? `${left} of ${total} states left to review` : 'Every state is reviewed',
    sections,
    filter,
    search,
    empty: catalog.length === 0,
    error: catalog.find((item) => item.key === params.get('flow'))?.error,
  }
}
