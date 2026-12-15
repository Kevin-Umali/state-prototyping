import { createElement } from 'react'
import { useStore } from 'zustand'
import { useSession } from '../providers/workspace.js'
import { usePlayback } from './use-playback.js'
import { Player } from './player.js'

function MountedPlayer() {
  const { player } = usePlayback()
  return player ? createElement(Player, player) : null
}

export function FlowPlayer() {
  const { store } = useSession()
  const running = useStore(store, (state) => !!state.playback)
  return running ? createElement(MountedPlayer) : null
}
