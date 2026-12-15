import { createElement } from 'react'
import { usePlayback } from './use-playback.js'
import { Player } from './player.js'

export function FlowPlayer() {
  const { player } = usePlayback()
  return player ? createElement(Player, player) : null
}
