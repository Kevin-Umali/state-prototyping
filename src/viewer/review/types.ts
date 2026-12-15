export type ChangeKind = 'changes' | 'added' | 'removed'
interface Change {
  label: string
  changes: { property: string; from: string; to: string }[]
  reasons: string[]
}
export interface Diff {
  state: string
  changes: Change[]
  added: string[]
  removed: string[]
  error?: string
}
