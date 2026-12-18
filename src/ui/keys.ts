import { currentScene } from '../engine/scene'
import { leaveBlock, travelOptions } from '../engine/travel'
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
  return !(mode === 'explore' && MOVE_KEYS[event.key] !== undefined)
}

function isTyping(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null
  return target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA'
}

/** 窓（または航路図）の中のボタンを上下キーで選べるようにする */
function moveFocus(event: KeyboardEvent, scope = '.overlay'): boolean {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return false
  const buttons = [...document.querySelectorAll<HTMLButtonElement>(`${scope} button:not([disabled])`)]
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

/** 地上と航路図で共通のキー（持ち物・日誌） */
function menuKey(event: KeyboardEvent, ctx: UiContext): boolean {
  if (event.key === 'i') {
    ctx.actions.toggleInventory(true)
    return true
  }
  if (event.key === 'j') {
    ctx.actions.toggleJournal(true)
    return true
  }
  return false
}

function exploreKey(event: KeyboardEvent, ctx: UiContext): boolean {
  const dir = MOVE_KEYS[event.key]
  if (dir) {
    ctx.actions.dispatch({ type: 'move', dir })
    return true
  }
  return menuKey(event, ctx)
}

/**
 * 数字キーで、航路図の番号の行き先を選ぶ。危険のない航路ならすぐ向かい、
 * 危険な航路や行けない行き先なら、その行き先のボタンにカーソルを置く（迂回か突っ切るかを選ぶ）。
 */
function routeNumber(event: KeyboardEvent, ctx: UiContext): boolean {
  const run = ctx.state.run
  const n = Number(event.key)
  if (!run || !Number.isInteger(n) || n < 1 || leaveBlock(run, ctx.data) !== null) return false
  const option = travelOptions(run, ctx.data)[n - 1]
  if (!option) return false
  if (option.hazard === null && option.blocked === null) {
    ctx.actions.dispatch({ type: 'travel', to: option.node.id, through: false })
    return true
  }
  document.querySelectorAll('.route-option')[n - 1]?.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus()
  return true
}

function routeKey(event: KeyboardEvent, ctx: UiContext): boolean {
  if (routeNumber(event, ctx)) return true
  if (event.key === 'l') {
    ctx.actions.dispatch({ type: 'land' })
    return true
  }
  if (event.key === 'm') {
    ctx.actions.dispatch({ type: 'shipMenu' })
    return true
  }
  return menuKey(event, ctx) || moveFocus(event, '.route-panel')
}

/** キーボード操作。処理したら true を返す。 */
export function handleKey(event: KeyboardEvent, ctx: UiContext): boolean {
  const { state } = ctx
  const run = state.run
  if (state.screen !== 'game' || !run || isTyping(event) || event.metaKey || event.ctrlKey || event.altKey) return false
  // 演出の間は Enter・スペース・Esc で飛ばす。ほかのキーでは何もしない（歩き出したりしない）
  const shot = state.cinema[0]
  if (shot) {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape') ctx.actions.endShot(shot)
    return true
  }
  if (state.inventoryOpen || state.journalOpen) {
    if (event.key === 'Escape' || event.key === 'i' || event.key === 'j') {
      ctx.actions.toggleInventory(false)
      ctx.actions.toggleJournal(false)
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
    case 'route':
      return routeKey(event, ctx)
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
