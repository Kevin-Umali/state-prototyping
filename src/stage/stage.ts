import { createDiffSession, type Difference } from '../../assets/review-shell/core/diff-session.js'
import type { Side } from '../types.js'
import { selectorFor, marker } from './targets.js'

const { parent: origin, base, side } = document.body.dataset
if (!origin || !base || parent === window) throw new Error('Open the preview through the local viewer.')
const query = new URLSearchParams(location.search)
let state = query.get('state')
const theme = query.get('theme') || 'light'
const paired = side === 'stage' && query.get('paired') === '1'
const sides: Side[] = paired
  ? ['before', 'after']
  : [side === 'before' || query.get('only') === 'before' ? 'before' : 'after']
const send = (message: object) => parent.postMessage(message, origin)
let view = query.get('view') || sides[0]
let percent = 50
let picking = false
let latest: Difference | null = null
document.body.style.cssText = 'margin:0;overflow:hidden'

function createLayer(name: Side) {
  const host = document.createElement('div')
  host.style.cssText =
    'position:absolute;inset:0;overflow:hidden;background:' + (theme === 'dark' ? '#18191d' : 'white')
  const frame = document.createElement('iframe')
  frame.style.cssText = 'display:block;width:100%;height:100%;border:none'
  frame.title = name === 'before' ? 'Before preview' : 'After preview'
  host.dataset.side = name
  host.append(frame)
  document.body.append(host)
  return { name, frame, host, ...marker(host) }
}
const layers = sides.map(createLayer)
function layout() {
  for (const { host, name, hide } of layers) {
    const before = name === 'before'
    hide()
    host.style.visibility = view === name || view === 'split' || view === 'slider' ? 'visible' : 'hidden'
    host.style.left = view === 'split' && !before ? 'calc(50% + 6px)' : '0'
    host.style.right = view === 'split' && before ? 'calc(50% + 6px)' : '0'
    host.style.clipPath =
      view !== 'slider'
        ? 'none'
        : before
          ? 'inset(0 ' + (100 - percent) + '% 0 0)'
          : 'inset(0 0 0 ' + percent + '%)'
  }
}
const session =
  paired && query.get('track') === '1'
    ? createDiffSession({
        getMeasuredFrames: () => ({ before: layers[0].frame, after: layers[1].frame }),
        getReasons: () => reasons,
        onStart: () => {},
        onResult: (diff, error) => {
          latest = diff
          const changes =
            diff?.entries.map(({ label, changes, reasons }) => ({ label, changes, reasons })) ?? []
          send({
            type: 'review:diff',
            state,
            error,
            changes,
            added: diff?.added.map((item) => item.label),
            removed: diff?.removed.map((item) => item.label),
          })
        },
      })
    : null
let reasons: unknown[] = []
if (session)
  import(base + 'notes.js')
    .then((module) => {
      if (Array.isArray(module.reasons)) reasons = module.reasons
      session.schedule()
    })
    .catch(() => {})
for (const layer of layers) {
  const { frame, name, mark, onScroll } = layer
  frame.addEventListener('load', () => {
    const doc = frame.contentDocument
    if (!doc) return
    if (query.get('player') === '1') {
      send({
        type: 'player:rendered',
        id: new URL(doc.URL).searchParams.get('state'),
        live: doc.documentElement.dataset.liveStates === 'true',
      })
      const pause = () => send({ type: 'player:pause' })
      doc.addEventListener('focusin', (event) => {
        if ((event.target as Element)?.matches?.('input,textarea,select,[contenteditable]')) pause()
      })
      doc.addEventListener('input', pause)
      doc.addEventListener('keydown', (event) => {
        if (
          event.key !== 'Escape' ||
          event.defaultPrevented ||
          doc.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')
        )
          return
        event.preventDefault()
        send({ type: 'player:escape' })
      })
    }
    doc.addEventListener(
      'pointermove',
      (event) => {
        if (picking && event.target instanceof doc.defaultView!.Element) mark(event.target)
      },
      true,
    )
    doc.addEventListener(
      'click',
      (event) => {
        if (!picking || !(event.target instanceof doc.defaultView!.Element)) return
        event.preventDefault()
        event.stopImmediatePropagation()
        mark(event.target)
        send({
          type: 'prototype:target',
          label: event.target.localName,
          selector: selectorFor(event.target),
          side: name,
          state,
          theme,
          width: frame.clientWidth,
        })
      },
      true,
    )
    doc.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape' && picking) {
          event.preventDefault()
          send({ type: 'prototype:cancel' })
        }
      },
      true,
    )
    doc.addEventListener('scroll', () => {
      onScroll()
      if (view !== 'slider') return
      const other = layers.find((item) => item !== layer)?.frame.contentWindow
      if (other && frame.contentWindow)
        other.scrollTo(frame.contentWindow.scrollX, frame.contentWindow.scrollY)
    })
    send({ type: 'prototype:ready' })
  })
  session?.attachFrame(frame)
  frame.src =
    base +
    name +
    '/frame.html?' +
    new URLSearchParams({ state: state ?? '', theme, reset: query.get('reset') || '0' })
}
layout()
window.addEventListener('message', (event) => {
  const message = event.data
  if (!message || typeof message !== 'object') return
  if (event.source === parent && event.origin === origin) {
    if (query.get('player') === '1' && message.type === 'player:render' && typeof message.id === 'string') {
      const frame = layers[0].frame
      const win = frame.contentWindow
      if (!win || !frame.contentDocument) return
      const url = new URL(win.location.href)
      url.searchParams.set('state', message.id)
      state = message.id
      if (frame.contentDocument.documentElement.dataset.liveStates !== 'true') {
        win.location.replace(url.href)
        return
      }
      win.history.replaceState(win.history.state, '', url)
      win.dispatchEvent(new CustomEvent('prototype:render-state', { detail: message.id }))
      requestAnimationFrame(() => send({ type: 'player:rendered', id: message.id, live: true }))
      return
    }
    if (message.type === 'review:view' && paired) {
      if (view === message.view && percent === message.percent) return
      view = message.view
      percent = message.percent
      layout()
    }
    if (message.type === 'prototype:annotate') {
      picking = message.active === true
      layers.forEach((item) => item.hide())
    }
    if (message.type === 'prototype:locate' && typeof message.selector === 'string') {
      const layer = layers.find((item) => item.name === message.side)
      try {
        const element = layer?.frame.contentDocument?.querySelector(message.selector)
        if (element && layer) {
          if (view !== layer.name && view !== 'split') {
            view = layer.name
            layout()
            send({ type: 'review:reveal', side: view })
          }
          layer.mark(element, true)
        }
      } catch {
        /* The component may have changed since the note was saved. */
      }
    }
    if (message.type === 'review:highlight') {
      const { kind, index } = message
      const entry = latest?.entries[index]
      const before =
        kind === 'removed'
          ? latest?.removed[index]?.beforeElement
          : kind === 'changes'
            ? entry?.beforeElement
            : null
      const after =
        kind === 'added'
          ? latest?.added[index]?.afterElement
          : kind === 'changes'
            ? entry?.afterElement
            : null
      const side = before && !after ? 'before' : after && !before ? 'after' : null
      if (side && view !== side && view !== 'split') {
        view = side
        layout()
        send({ type: 'review:reveal', side })
      }
      for (const layer of layers) {
        layer.hide()
        const target = layer.name === 'before' ? before : after
        if (target) layer.mark(target, true)
      }
    }
  } else if (
    event.origin === location.origin &&
    layers.some((item) => item.frame.contentWindow === event.source) &&
    !picking &&
    message.type === 'prototype:select-state' &&
    typeof message.id === 'string'
  ) {
    send({ type: message.type, id: message.id })
  }
})
send({ type: 'prototype:ready' })
