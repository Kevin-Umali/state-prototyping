export const MODES = ['before', 'after', 'split', 'slider'] as const
export const WIDTHS = [
  { label: 'Fit', value: 0 },
  { label: 'Desktop', value: 1100 },
  { label: 'Tablet', value: 768 },
  { label: 'Phone', value: 390 },
  { label: 'Small', value: 320 },
] as const
export const DEFAULT_SPLIT = 50
export const SIDEBAR_BREAKPOINT = 1050
export const SPLIT_GAP = 12
