import type { Dir, RunState } from '../engine/state'
import type { UiContext } from './app'
import { byInput } from './device'
import { button, h } from './dom'

/**
 * 地上を歩く十字ボタン。押すとすぐ1歩、押し続けると歩き続ける。
 * 歩くたびに画面が描き直されてボタンが入れ替わるので、指を離したのは文書全体で受け取る。
 */
function walkButton(ctx: UiContext, label: string, dir: Dir, enabled: boolean): HTMLButtonElement {
  const el = h('button', { class: `btn pad ${dir}`, title: label, disabled: !enabled, attrs: { type: 'button' } }, label)
  el.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return
    event.preventDefault()
    const stop = (): void => {
      ctx.actions.stopWalking()
      document.removeEventListener('pointerup', stop)
      document.removeEventListener('pointercancel', stop)
    }
    document.addEventListener('pointerup', stop)
    document.addEventListener('pointercancel', stop)
    ctx.actions.walkHold(dir)
  })
  // キーボード（Enter・スペース）で押したときは1歩だけ
  el.addEventListener('click', (event) => {
    if (event.detail === 0) ctx.actions.dispatch({ type: 'move', dir })
  })
  return el
}

function walkPad(ctx: UiContext, enabled: boolean): HTMLElement {
  return h(
    'div',
    { class: 'dpad walk-pad' },
    walkButton(ctx, '↑', 'up', enabled),
    walkButton(ctx, '←', 'left', enabled),
    walkButton(ctx, '→', 'right', enabled),
    walkButton(ctx, '↓', 'down', enabled),
  )
}

/** 画面下の操作：十字ボタンと、持ち物・日誌などのボタン（宇宙にいる間は十字ボタンを畳む） */
export function renderControls(ctx: UiContext, run: RunState): HTMLElement {
  const free = !ctx.state.inventoryOpen && !ctx.state.journalOpen && ctx.state.cinema.length === 0
  const exploring = run.mode.kind === 'explore' && free
  const routing = run.mode.kind === 'route' && free
  return h(
    'div',
    { class: run.landed ? 'controls' : 'controls routing' },
    run.landed ? walkPad(ctx, exploring) : null,
    h(
      'div',
      { class: 'menu-buttons' },
      button(byInput('持ち物（I）', '持ち物'), () => ctx.actions.toggleInventory(true), { class: 'btn', disabled: !(exploring || routing) }),
      button(byInput('航海日誌（J）', '航海日誌'), () => ctx.actions.toggleJournal(true), { class: 'btn', disabled: !(exploring || routing) }),
      button('記録を見る', () => ctx.actions.goto('records'), { class: 'btn', disabled: !(exploring || routing) }),
    ),
  )
}
