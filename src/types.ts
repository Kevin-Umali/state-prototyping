export type Theme = 'light' | 'dark'
export type Side = 'before' | 'after'
export interface Pin {
  id: string
  state: string
  comment: string
  selector: string
  label: string
  width: number
  theme: Theme
  side?: Side
  owner?: string
}
export interface State {
  id: string
  area: string
  label: string
  kind?: string
  description?: string
  transitions?: { action: string; to: string; afterMs?: number }[]
  owner?: string
}
export interface Feedback {
  revision: number
  notes: Record<string, string>
  annotations: Pin[]
  reviewed: string[]
}
export interface Entry {
  key: string
  folder: string
  title: string
}
export interface Flow extends Entry {
  base: string
  areas: { id: string; label: string }[]
  states: State[]
  entry: string
  beforeOnly: boolean
  comparison: boolean
  tracking: boolean
  feedback: Feedback
  lockedAreas: string[]
  violations: string[]
  error?: undefined
}
export type CatalogItem = Flow | (Entry & { error: string })
