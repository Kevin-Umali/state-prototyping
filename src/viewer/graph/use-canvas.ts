import { useCallback, useMemo, useEffect, useRef } from 'react'
import { useReactFlow, useNodesState, useViewport } from '@xyflow/react'
import { createGraph, CARD, type ScreenNode } from './screens-graph.js'
import { markLeaving } from './transitions-routing.js'
import { useSession } from '../providers/workspace.js'
import type { Theme } from '../../types.js'
const glide = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280)
export function useCanvas(active: string, theme: Theme, noted: Set<string>, reviewed: string[]) {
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
        data: {
          ...node.data,
          active: node.id === active,
          noted: noted.has(node.id),
          reviewed: reviewed.includes(node.id),
          theme,
        },
      })),
    [positions, active, noted, reviewed, theme],
  )
  const edges = useMemo(() => markLeaving(graph.edges, active), [graph, active])
  const focus = useCallback(
    (id: string, smooth = false) => {
      const node = viewport.getNode(id)
      if (!node || !pane.current) return
      const scale = Math.min(1.15, (pane.current.clientWidth - 40) / CARD.width)
      void viewport.setCenter(
        node.position.x + CARD.width / 2,
        node.position.y + CARD.height / 2 + 24 / scale,
        {
          zoom: scale,
          duration: smooth ? glide() : 0,
        },
      )
    },
    [viewport],
  )
  const fit = useCallback(() => {
    void viewport.fitView({
      padding: { left: '24px', right: '24px', top: '64px', bottom: '92px' },
      maxZoom: 1,
    })
  }, [viewport])
  const layout = useCallback(() => {
    if (!pane.current) return
    const { width, height } = viewport.getNodesBounds(viewport.getNodes())
    const { clientWidth, clientHeight } = pane.current
    // Open on the current state when the whole journey would be too small to read.
    const readable = clientWidth >= 600 && Math.min(clientWidth / width, clientHeight / height) >= 0.3
    if (!readable) focus(store.getState().active)
    else fit()
  }, [focus, store, fit, viewport])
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
    const { x, y } = viewport.flowToScreenPosition({
      x: node.position.x + CARD.width / 2,
      y: node.position.y + CARD.height / 2,
    })
    if (x < box.left || x > box.right || y < box.top || y > box.bottom) focus(active)
  }

  return {
    pane,
    nodes,
    edges,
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
