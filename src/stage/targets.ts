export function selectorFor(element: Element) {
  const parts: string[] = []
  for (let current: Element | null = element; current; current = current.parentElement) {
    if (current.id) {
      const id = '#' + CSS.escape(current.id)
      if (current.ownerDocument.querySelectorAll(id).length === 1) return [id, ...parts].join(' > ')
    }
    let part = CSS.escape(current.localName)
    if (current.parentElement) {
      const name = current.localName
      const peers = Array.from(current.parentElement.children).filter((child) => child.localName === name)
      if (peers.length > 1) part += ':nth-of-type(' + (peers.indexOf(current) + 1) + ')'
    }
    parts.unshift(part)
  }
  return parts.join(' > ')
}

export function marker(host: HTMLElement) {
  const box = document.createElement('div')
  box.style.cssText =
    'position:absolute;pointer-events:none;z-index:2;background:#5856ec1a;outline:2px solid #6261f5;outline-offset:-2px;border-radius:5px'
  host.append(box)
  box.hidden = true
  let timer = 0
  let located: Element | null = null
  const hide = () => {
    located = null
    box.hidden = true
    clearTimeout(timer)
  }
  const mark = (element: Element, scroll = false) => {
    hide()
    if (scroll) {
      located = element
      element.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
    const { x, y, width, height } = element.getBoundingClientRect()
    Object.assign(box.style, { left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px' })
    box.hidden = false
    if (scroll) timer = window.setTimeout(hide, 2400)
  }
  const onScroll = () => {
    if (!located) return hide()
    const { x, y } = located.getBoundingClientRect()
    Object.assign(box.style, { left: x + 'px', top: y + 'px' })
  }
  return { hide, mark, onScroll }
}
