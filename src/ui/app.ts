import type { GameData } from '../data/schema'
import { discardBrokenRun, loadRun, saveRun } from '../engine/save'
import type { RunState } from '../engine/state'
import { createActions, playStep, type ActionDeps } from './appActions'
import { commitPatch, initialState, isFree, type UiState } from './appState'
import { createRenderer, listenToPage } from './appView'
import { prefersStill } from './art/animate'
import { shotsFor } from './cinema'
import { createWalker } from './walker'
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
  const commit = (prev: RunState, run: RunState, extra: Partial<UiState> = {}): void => {
    // 動きを減らす設定なら、演出は流さない
    const shots = prefersStill() ? [] : shotsFor(prev, run, data)
    set({ ...commitPatch(state, prev, run, store), cinema: [...state.cinema, ...shots], ...extra })
  }
  const playable = (): RunState | null =>
    state.screen === 'game' && !state.inventoryOpen && !state.journalOpen && state.cinema.length === 0 && state.run && isFree(state.run) ? state.run : null
  const walker = createWalker({
    data,
    getRun: playable,
    move: (dir) => playStep(deps, { type: 'move', dir }),
  })
  const deps: ActionDeps = { root, data, store, walker, getState, set, setQuiet, commit }
  const actions = createActions(deps)
  const view = { root, data, store, actions, getState, set }
  render = createRenderer(view)
  listenToPage(view, () => {
    if (state.run && state.run.mode.kind !== 'ending') saveRun(store, state.run)
  })
  render()
}
