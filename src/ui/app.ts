import type { GameData } from '../data/schema'
import { discardBrokenRun, loadRun, saveRun } from '../engine/save'
import type { RunState } from '../engine/state'
import { createActions } from './appActions'
import { PLAY_FAILED, commitPatch, initialState, type UiState } from './appState'
import { createRenderer, listenToPage } from './appView'
import { createFlight } from './flight'
import { updateStatus } from './game'
import type { SafeStore } from './storage'

export type { Screen, UiActions, UiContext, UiState } from './appState'

/** 画面を組み立てて、遊べるようにする */
export function startApp(root: HTMLElement, data: GameData, store: SafeStore): void {
  const loaded = loadRun(store, data)
  if (loaded.status === 'broken') discardBrokenRun(store)
  let state: UiState = initialState(loaded.status, store)
  let render = (): void => {}
  const getState = (): UiState => state
  const setQuiet = (patch: Partial<UiState>): void => {
    state = { ...state, ...patch }
  }
  const set = (patch: Partial<UiState>): void => {
    setQuiet(patch)
    render()
  }
  const commit = (prev: RunState, run: RunState): void => set(commitPatch(state, prev, run, store))
  const flight = createFlight({
    root,
    data,
    getRun: () => (state.screen === 'game' && !state.inventoryOpen ? state.run : null),
    onFrame: (run) => {
      setQuiet({ run })
      updateStatus(root, run)
    },
    onChange: commit,
    onError: () => set({ notice: PLAY_FAILED }),
    save: (run) => saveRun(store, run),
  })
  const actions = createActions({ root, data, store, flight, getState, set, setQuiet, commit })
  const view = { root, data, store, actions, flight, getState, set }
  render = createRenderer(view)
  listenToPage(view, () => {
    if (state.run && state.run.mode.kind !== 'ending') saveRun(store, state.run)
  })
  render()
}
