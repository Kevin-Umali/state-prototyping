import { createContext, createElement, useContext, type ReactNode } from 'react'
import { ReactFlowProvider } from '@xyflow/react'
import type { Flow } from '../../types.js'
import { createWorkspace, actionsFor } from '../stores/workspace.js'

export function createSession(project: string, flow: Flow, params: URLSearchParams) {
  const store = createWorkspace(flow, params)
  return { project, flow, store, actions: actionsFor(flow, store) }
}
type Session = ReturnType<typeof createSession>
const WorkspaceContext = createContext<Session | null>(null)
export function WorkspaceProvider({ session, children }: { session: Session; children?: ReactNode }) {
  return createElement(
    WorkspaceContext.Provider,
    { value: session },
    createElement(ReactFlowProvider, null, children),
  )
}
export function useSession() {
  const session = useContext(WorkspaceContext)
  if (!session) throw new Error('Wrap this view in WorkspaceProvider.')
  return session
}
