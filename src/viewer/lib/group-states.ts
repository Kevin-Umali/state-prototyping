import type { Flow } from '../../types.js'
export function groupStates(flow: Flow, search: string) {
  const query = search.trim().toLowerCase()
  return flow.areas
    .map((area) => ({
      ...area,
      locked: flow.lockedAreas.includes(area.id),
      items: flow.states.filter(
        (item) =>
          item.area === area.id &&
          [item.label, item.kind, item.description, area.label].join(' ').toLowerCase().includes(query),
      ),
    }))
    .filter((group) => group.items.length)
}
