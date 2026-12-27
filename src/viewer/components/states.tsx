import type { WorkspaceProps } from '../hooks/use-workspace.js'
import { StateList } from './state-list.js'

export const States = (props: WorkspaceProps['sidebar']) => (
  <aside className="states" aria-label="States">
    <StateList verb="Select" {...props} />
  </aside>
)
