import type { Dir, RunState } from '../engine/state'
import type { UiContext } from './app'
import { byInput } from './device'
import { button, h } from './dom'

/** 押している間だけ効く、宇宙の操縦ボタン */
function holdButton(ctx: UiContext, label: string, control: string, cls: string): HTMLButtonElement {
  const el = button(label, () => undefined, { class: `btn pad ${cls}`, title: label })
  const press = (down: boolean) => (event: Event) => {
    event.preventDefault()
    ctx.actions.hold(control, down)
  }
  el.addEventListener('pointerdown', press(true))
  ;['pointerup', 'pointerleave', 'pointercancel'].forEach((type) => el.addEventListener(type, press(false)))
  return el
}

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

function flightPad(ctx: UiContext): HTMLElement {
  return h(
    'div',
    { class: 'dpad flight-pad' },
    holdButton(ctx, '噴射', 'thrust', 'up'),
    holdButton(ctx, '←', 'left', 'left'),
    holdButton(ctx, '→', 'right', 'right'),
    holdButton(ctx, '逆噴射', 'reverse', 'down'),
  )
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

/** 画面下の操作：十字ボタン（宇宙では操縦ボタン）と、持ち物などのボタン */
export function renderControls(ctx: UiContext, run: RunState): HTMLElement {
  const free = !ctx.state.inventoryOpen
  const exploring = run.mode.kind === 'explore' && free
  const flying = run.mode.kind === 'space' && free
  return h(
    'div',
    { class: flying ? 'controls flying' : 'controls' },
    flying ? flightPad(ctx) : walkPad(ctx, exploring),
    h(
      'div',
      { class: 'menu-buttons' },
      flying ? button(byInput('近づく（Enter）', '近づく'), () => ctx.actions.dispatch({ type: 'approach' }), { class: 'btn approach' }) : null,
      flying ? button(byInput('船内へ（M）', '船内へ'), () => ctx.actions.dispatch({ type: 'shipMenu' }), { class: 'btn' }) : null,
      button(byInput('持ち物（I）', '持ち物'), () => ctx.actions.toggleInventory(true), { class: 'btn', disabled: !(exploring || flying) }),
      button('記録を見る', () => ctx.actions.goto('records'), { class: 'btn', disabled: !(exploring || flying) }),
    ),
  )
}
