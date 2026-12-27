import { ReactFlow, Background } from '@xyflow/react'
import { Tool } from '../components/common.js'
import { TYPES } from './screens.js'
import { EDGE_TYPES } from './transitions.js'
import { Button } from '@ui-sdk/react/button'
import type { WorkspaceProps } from '../hooks/use-workspace.js'
import { ArrowCounterClockwiseIcon, MinusIcon, PlusIcon, PlayIcon, ArrowsOutIcon } from '../icons.js'
export const Canvas = ({
  flow,
  pane,
  nodes,
  edges,
  onNodesChange,
  zoom,
  layout,
  inspect,
  open,
  dismissPanels,
  focus,
  active,
  reset,
  fit,
  zoomIn,
  zoomOut,
  run,
}: WorkspaceProps['canvas']) => (
  <main aria-label={flow.title}>
    {flow.violations.length > 0 && (
      <div role="alert" className="violation">
        {flow.violations.join(' ')}
      </div>
    )}
    <div className="graph" ref={pane}>
      <ReactFlow
        className={zoom < 65 ? 'overview' : ''}
        style={{ '--zoom': zoom / 100 } as React.CSSProperties}
        nodeTypes={TYPES}
        edgeTypes={EDGE_TYPES}
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        nodesConnectable={false}
        edgesFocusable={false}
        deleteKeyCode={null}
        minZoom={0.2}
        maxZoom={2}
        onInit={layout}
        onNodeClick={(_, node) => inspect(node.id)}
        onPaneClick={dismissPanels}
        onNodeDoubleClick={(_, node) => open(node.id)}
        zoomOnDoubleClick={false}
      >
        <Background gap={20} size={1} color="var(--dot)" />
      </ReactFlow>

      <div className="tools" role="group" aria-label="Canvas controls">
        <Tool label="Zoom out" icon={MinusIcon} onClick={zoomOut} />
        <Button
          aria-label="Focus current state"
          title="Focus current state"
          onClick={() => focus(active, true)}
        >
          {zoom}%
        </Button>
        <Tool label="Zoom in" icon={PlusIcon} onClick={zoomIn} />
        <Tool label="Fit to view" icon={ArrowsOutIcon} onClick={fit} />
        <Tool label="Reset layout" icon={ArrowCounterClockwiseIcon} onClick={reset} />
        <Button className="primary" aria-label="Run flow" onClick={run}>
          <PlayIcon size={15} weight="fill" />
          <span>Run flow</span>
        </Button>
      </div>
    </div>
  </main>
)
