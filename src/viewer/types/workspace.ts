import type { MODES } from '../constants/preview.js'
export type Mode = (typeof MODES)[number]
export type Panel = 'notes' | 'changes' | ''
export type Dialog = 'run' | 'preview' | 'notes' | ''
