import { currentScene } from '../engine/scene'
import { nearbyPoi } from '../engine/space'
import type { Dir } from '../engine/state'
import type { UiContext, UiState } from './app'
import { currentPages, inRecall, pagerDone } from './pager'

const MOVE_KEYS: Readonly<Record<string, Dir>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
}

const ADVANCE_KEYS = new Set(['Enter', ' '])

/** 押しっぱなし（キーリピート）を止めるべきか。歩く・飛ぶ操作と文字入力だけはリピートを許す。 */
export function isHeldKeyBlocked(event: KeyboardEvent, state: UiState): boolean {
  if (!event.repeat || isTyping(event)) return false
  const mode = state.screen === 'game' && !state.inventoryOpen ? state.run?.mode.kind : undefined
  return !((mode === 'explore' || mode === 'space') && MOVE_KEYS[event.key] !== undefined)
}

function isTyping(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null
  return target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA'
}

/** 窓の中のボタンを上下キーで選べるようにする */
function moveFocus(event: KeyboardEvent): boolean {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return false
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('.overlay button:not([disabled])')]
  if (buttons.length === 0) return false
  const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
  const step = event.key === 'ArrowDown' ? 1 : -1
  const index = current < 0 ? (step > 0 ? 0 : buttons.length - 1) : (current + step + buttons.length) % buttons.length
  buttons[index]?.focus()
  return true
}

function focusedChoice(): boolean {
  return document.activeElement instanceof HTMLButtonElement && document.activeElement.closest('.overlay') !== null
}

/** 文章を読んでいる間（場面・結末）のキー */
function readingKey(event: KeyboardEvent, ctx: UiContext): boolean {
  const { state, data, actions } = ctx
  const run = state.run
  if (!run) return false
  if (inRecall(state, run, data)) {
    if (!ADVANCE_KEYS.has(event.key)) return false
    actions.advance()
    return true
  }
  const done = pagerDone(state, currentPages(run, data).length)
  if (!done) {
    if (!ADVANCE_KEYS.has(event.key)) return false
    actions.advance()
    return true
  }
  if (run.mode.kind === 'scene') {
    const n = Number(event.key)
    const choice = Number.isInteger(n) && n >= 1 ? currentScene(run, data)?.choices[n - 1] : undefined
    if (choice && !choice.locked) {
      actions.dispatch({ type: 'choose', index: choice.index })
      return true
    }
  }
  // 読み終えた直後の Enter で、うっかり選ばないようにする（まず選択肢にカーソルを置く）
  if (ADVANCE_KEYS.has(event.key) && !focusedChoice()) {
    document.querySelector<HTMLButtonElement>('.overlay button:not([disabled])')?.focus()
    return true
  }
  return moveFocus(event)
}

function exploreKey(event: KeyboardEvent, ctx: UiContext): boolean {
  const dir = MOVE_KEYS[event.key]
  if (dir) {
    ctx.actions.dispatch({ type: 'move', dir })
    return true
  }
  if (event.key === 'i') {
    ctx.actions.toggleInventory(true)
    return true
  }
  return false
}

function spaceKey(event: KeyboardEvent, ctx: UiContext): boolean {
  const run = ctx.state.run
  if (!run) return false
  if (ADVANCE_KEYS.has(event.key)) {
    if (nearbyPoi(run, ctx.data)) ctx.actions.dispatch({ type: 'approach' })
    return true
  }
  if (event.key === 'm') {
    ctx.actions.dispatch({ type: 'shipMenu' })
    return true
  }
  if (event.key === 'i') {
    ctx.actions.toggleInventory(true)
    return true
  }
  // 操縦キーは flight が受け持つ。ここではページがずれないよう止めるだけ
  return MOVE_KEYS[event.key] !== undefined
}

/** キーボード操作。処理したら true を返す。 */
export function handleKey(event: KeyboardEvent, ctx: UiContext): boolean {
  const { state } = ctx
  const run = state.run
  if (state.screen !== 'game' || !run || isTyping(event) || event.metaKey || event.ctrlKey || event.altKey) return false
  if (state.inventoryOpen) {
    if (event.key === 'Escape' || event.key === 'i') {
      ctx.actions.toggleInventory(false)
      return true
    }
    return moveFocus(event)
  }
  switch (run.mode.kind) {
    case 'scene':
    case 'ending':
      return readingKey(event, ctx)
    case 'explore':
      return exploreKey(event, ctx)
    case 'space':
      return spaceKey(event, ctx)
    case 'shop':
      if (event.key === 'Escape') {
        ctx.actions.dispatch({ type: 'close' })
        return true
      }
      return moveFocus(event)
    default:
      return false
  }
}
