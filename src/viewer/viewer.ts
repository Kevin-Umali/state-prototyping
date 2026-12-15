import './agent.js'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { WorkspaceProvider, createSession } from './providers/workspace.js'
import '@xyflow/react/dist/style.css'
import './viewer.css'
import './library.css'
import './canvas.css'
import { Library } from './components/library.js'
import { Workspace } from './components/workspace.js'
import { useLibrary } from './hooks/use-library.js'
import { useWorkspace } from './hooks/use-workspace.js'
import { applyTheme, initialTheme } from './lib/theme.js'
import type { CatalogItem } from '../types.js'
import './design.css'

const params = new URLSearchParams(location.search)
const { project, catalog }: { project: string; catalog: CatalogItem[] } = JSON.parse(
  document.getElementById('catalog')!.textContent!,
)
const flow = catalog.find((item) => item.key === params.get('flow'))
const root = createRoot(document.getElementById('root')!)
applyTheme(initialTheme())
if (flow && !('error' in flow)) {
  document.title = flow.title + ' · State review'
  const session = createSession(project, flow, params)
  const ConnectedWorkspace = () => createElement(Workspace, useWorkspace())
  root.render(createElement(WorkspaceProvider, { session }, createElement(ConnectedWorkspace)))
} else {
  const ConnectedLibrary = () => createElement(Library, useLibrary(catalog, params, project))
  root.render(createElement(ConnectedLibrary))
}
