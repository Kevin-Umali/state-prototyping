import type { Flow } from '../../types.js'
import type { Mode, Dialog, Panel } from '../types/workspace.js'
import { MODES, WIDTHS, DEFAULT_SPLIT } from '../constants/preview.js'
export interface PreviewLocation {
  active: string
  dialog: Dialog
  view: Mode
  width: number
  split: number
  panel: Panel
}
export function readPreviewLocation(flow: Flow, params: URLSearchParams): PreviewLocation {
  const requested = params.get('state')
  const active = flow.states.find((item) => item.id === requested)?.id ?? flow.entry
  const view = MODES.find((mode) => mode === params.get('view'))
  const defaults: PreviewLocation = {
    active,
    dialog: '',
    view: flow.beforeOnly ? 'before' : 'after',
    width: 0,
    split: DEFAULT_SPLIT,
    panel: '',
  }
  if (!view) return defaults
  const width = WIDTHS.find((item) => item.value === Number(params.get('width')))?.value ?? 0
  const split = Number(params.get('split') || DEFAULT_SPLIT)
  const panel = params.get('panel')
  return {
    active,
    dialog: 'preview',
    view: flow.comparison ? view : defaults.view,
    width,
    split: Number.isInteger(split) && split >= 0 && split <= 100 ? split : DEFAULT_SPLIT,
    panel: panel === 'notes' || (panel === 'changes' && flow.tracking) ? panel : '',
  }
}
export function previewUrl(href: string, { active, dialog, view, width, split, panel }: PreviewLocation) {
  const url = new URL(href)
  url.searchParams.set('state', active)
  for (const [key, value] of Object.entries({ view, width, split, panel })) {
    if (dialog === 'preview' && value !== '') url.searchParams.set(key, String(value))
    else url.searchParams.delete(key)
  }
  return url
}
