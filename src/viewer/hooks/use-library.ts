import { useState } from 'react'
import type { CatalogItem } from '../../types.js'
import { initialTheme, applyTheme } from '../lib/theme.js'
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
  const folders =
    folder || query
      ? []
      : [...new Set(catalog.map((item) => item.folder).filter(Boolean))].map((name) => ({
          title: heading(name),
          url: '/?folder=' + encodeURIComponent(name),
          count: catalog.filter((item) => item.folder === name).length,
        }))
  const flows = catalog
    .filter(
      (item) =>
        (folder ? item.folder === folder : query || !item.folder) &&
        (item.folder + ' ' + item.title).toLowerCase().includes(query),
    )
    .map((item) => {
      const url = '/?flow=' + encodeURIComponent(item.key)
      const title = (query && item.folder ? heading(item.folder) + ' / ' : '') + item.title
      if ('error' in item) return { url, title, error: item.error }
      const { notes, annotations, reviewed } = item.feedback
      return {
        url,
        title,
        locked: item.lockedAreas.length,
        count: item.states.length,
        reviewed: reviewed.length,
        comments: Object.values(notes).filter((text) => text.trim()).length + annotations.length,
        kind: item.beforeOnly ? 'Before' : item.comparison ? 'Comparison' : 'After',
      }
    })
  return {
    project,
    theme,
    toggle,
    folder,
    title: folder ? heading(folder) : 'Prototypes',
    folders,
    flows,
    filter,
    search,
    empty: catalog.length === 0,
    error: catalog.find((item) => item.key === params.get('flow'))?.error,
  }
}
