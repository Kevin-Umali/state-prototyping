import { useRef, useState, useEffect } from 'react'
export function useElementWidth() {
  const viewport = useRef<HTMLDivElement>(null)
  const [size, resize] = useState(0)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => resize(Math.round(entry.contentRect.width)))
    if (viewport.current) observer.observe(viewport.current)
    return () => observer.disconnect()
  }, [])

  return { viewport, size }
}
