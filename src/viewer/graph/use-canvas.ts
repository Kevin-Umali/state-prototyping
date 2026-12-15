import { useCallback, useMemo, useEffect, useRef } from 'react'
import { useReactFlow, useNodesState, useViewport } from '@xyflow/react'
import { createGraph, type ScreenNode } from './screens-graph.js'
import { useSession } from '../providers/workspace.js'
import type { Theme } from '../../types.js'
export function useCanvas(active: string, theme: Theme, noted: Set<string>) {
  const { flow, store, actions } = useSession()
  const graph = useMemo(() => createGraph(flow), [flow])
  const [positions, setNodes, onNodesChange] = useNodesState(graph.initial)
  const viewport = useReactFlow<ScreenNode>()
  const { zoom } = useViewport()
  const pane = useRef<HTMLDivElement>(null)
  const nodes = useMemo(
    () =>
      positions.map((node) => ({
        ...node,
        data: { ...node.data, active: node.id === active, noted: noted.has(node.id), theme },
      })),
    [positions, active, noted, theme],
  )
  const focus = useCallback(
    (id: string) => {
      const node = viewport.getNode(id)
      if (!node || !pane.current) return
      const scale = Math.min(1.15, (pane.current.clientWidth - 40) / 346)
      void viewport.setCenter(node.position.x + 173, node.position.y + 184 + 24 / scale, { zoom: scale })
    },
    [viewport],
  )
  const fit = useCallback(() => {
    void viewport.fitView({
      padding: { left: '24px', right: '24px', top: '74px', bottom: '92px' },
      maxZoom: 1,
    })
  }, [viewport])
  const layout = useCallback(() => {
    if ((pane.current?.clientWidth ?? 0) < 600) focus(store.getState().active)
    else fit()
  }, [focus, store, fit])
  useEffect(() => {
    const observer = new ResizeObserver(layout)
    if (pane.current) observer.observe(pane.current)
    return () => observer.disconnect()
  }, [layout])
  const close = () => {
    const running = !!store.getState().playback
    actions.dismiss()
    if (running) return
    const node = viewport.getNode(active)
    const box = pane.current?.getBoundingClientRect()
    if (!node || !box) return
    const { x, y } = viewport.flowToScreenPosition({ x: node.position.x + 173, y: node.position.y + 184 })
    if (x < box.left || x > box.right || y < box.top || y > box.bottom) focus(active)
  }

  return {
    pane,
    nodes,
    edges: graph.edges,
    run: actions.player.start,
    onNodesChange,
    layout,
    fit,
    focus,
    close,
    zoom: Math.round(zoom * 100),
    zoomIn: () => viewport.zoomIn(),
    zoomOut: () => viewport.zoomOut(),
    reset: () => {
      setNodes(graph.initial)
      requestAnimationFrame(layout)
    },
  }
}
