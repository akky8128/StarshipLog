import type { GameData } from '../data/schema'
import { loadRun } from '../engine/save'
import type { UiActions, UiState } from './appState'
import type { Flight } from './flight'
import { handleKey, isHeldKeyBlocked } from './keys'
import { typewrite } from './pager'
import { renderScreen } from './render'
import type { SafeStore } from './storage'

export interface ViewDeps {
  readonly root: HTMLElement
  readonly data: GameData
  readonly store: SafeStore
  readonly actions: UiActions
  readonly flight: Flight
  getState(): UiState
  set(patch: Partial<UiState>): void
}

/** 同じ画面のままか見分ける鍵（同じなら、押していたボタンにフォーカスを戻す） */
export function viewKey(state: UiState): string {
  const mode = state.run?.mode
  const detail = mode?.kind === 'scene' ? mode.scene : mode?.kind === 'ending' ? `${mode.ending}${state.recall}${state.endingSummary}` : ''
  return `${state.screen}|${mode?.kind ?? ''}|${detail}|${state.inventoryOpen}|${state.confirm}`
}

function focusAfterRender(root: HTMLElement, sameView: boolean, focusedIndex: number): void {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('button')]
  const kept = sameView && focusedIndex >= 0 ? buttons[focusedIndex] : undefined
  const target =
    (kept && !kept.disabled ? kept : null) ??
    root.querySelector<HTMLElement>('[data-autofocus]') ??
    // 場面の選択肢には自動でカーソルを置かない（ページ送りの Enter でうっかり選ばないように）
    root.querySelector<HTMLElement>('.overlay .choices:not(.scene-choices) button:not([disabled])')
  target?.focus({ preventScroll: true })
}

/** 画面を描き直す関数を作る。描いた後に、今のページを1文字ずつ流し、宇宙の描画を起こす。 */
export function createRenderer(d: ViewDeps): () => void {
  let lastView = ''
  let stopTyping: (() => void) | null = null

  const startTyping = (): void => {
    stopTyping?.()
    stopTyping = null
    const el = d.root.querySelector<HTMLElement>('[data-typing]')
    if (!el || d.getState().typed) return
    stopTyping = typewrite(el, el.dataset['typing'] ?? '', () => {
      stopTyping = null
      d.set({ typed: true })
    })
  }

  return () => {
    const state = d.getState()
    const focusedIndex = [...d.root.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement)
    const view = viewKey(state)
    const sameView = view === lastView
    lastView = view
    const hasSave = state.screen === 'title' && loadRun(d.store, d.data).status === 'ok'
    // 描き直すと仮想スティックの部品も作り直されて指を離したのが届かないので、倒しを戻しておく
    d.flight.stick(null)
    d.root.replaceChildren(renderScreen({ state, data: d.data, actions: d.actions, hasSave }))
    focusAfterRender(d.root, sameView, focusedIndex)
    startTyping()
    d.flight.wake()
  }
}

/** キー操作と、ページを閉じる時の保存 */
export function listenToPage(d: ViewDeps, saveNow: () => void): void {
  document.addEventListener('keydown', (event) => {
    d.flight.key(event, true)
    const state = d.getState()
    // 押しっぱなしで選択肢が次々に選ばれないようにする（歩く・飛ぶ操作だけは押しっぱなしで続ける）
    if (isHeldKeyBlocked(event, state)) return event.preventDefault()
    if (handleKey(event, { state, data: d.data, actions: d.actions, hasSave: false })) event.preventDefault()
  })
  document.addEventListener('keyup', (event) => d.flight.key(event, false))
  window.addEventListener('blur', () => {
    d.flight.releaseAll()
    d.actions.stopWalking()
  })
  // 画面を回したり大きさを変えたりしたら、地図の映し方を合わせ直す（名前の入力中は描き直さない）
  let resizeTimer = 0
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer)
    resizeTimer = window.setTimeout(() => {
      if (d.getState().screen === 'game') d.set({})
    }, 200)
  })
  // 飛行中の位置は2秒ごとにしか保存しないので、ページを閉じる時にも保存する
  window.addEventListener('pagehide', saveNow)
}
