import type { GameData } from '../data/schema'
import { currentGoal } from '../engine/text'
import type { Dir, RunState } from '../engine/state'
import type { UiContext } from './app'
import { button, h, windowBox } from './dom'
import { groundCanvas } from './art/ground'
import { renderEnding } from './ending'
import { renderInventory, renderScene, renderShop } from './overlays'

interface StatView {
  readonly key: string
  readonly label: string
  readonly value: string
  readonly warn: boolean
}

function statViews(run: RunState): StatView[] {
  const s = run.stats
  return [
    { key: 'hp', label: 'HP', value: `${s.hp}/${s.maxHp}`, warn: s.hp <= 30 },
    { key: 'oxygen', label: '酸素', value: `${s.oxygen}/${s.maxOxygen}`, warn: s.oxygen <= s.maxOxygen * 0.25 },
    { key: 'fuel', label: '燃料', value: `${s.fuel}/${s.maxFuel}`, warn: s.fuel <= s.maxFuel * 0.2 },
    { key: 'money', label: 'お金', value: `${s.money}`, warn: false },
  ]
}

/** 宇宙を飛んでいる間、画面全体を描き直さずに数値だけ更新する */
export function updateStatus(root: HTMLElement, run: RunState): void {
  statViews(run).forEach((v) => {
    const el = root.querySelector<HTMLElement>(`[data-stat="${v.key}"]`)
    if (!el) return
    const value = el.querySelector('.stat-value')
    if (value && value.textContent !== v.value) value.textContent = v.value
    el.classList.toggle('warn', v.warn)
  })
}

function placeName(run: RunState, data: GameData): string {
  if (run.poi === null) return `宇宙　─　${run.setup.shipName}`
  return data.areas[run.area]?.name ?? ''
}

function renderStatus(run: RunState, data: GameData): HTMLElement {
  const goal = currentGoal(run, data)
  return windowBox(
    'status',
    h('div', { class: 'status-top' }, h('span', { class: 'status-name' }, run.playerName), h('span', { class: 'status-place' }, placeName(run, data))),
    h(
      'div',
      { class: 'stats' },
      statViews(run).map((v) =>
        h('div', { class: v.warn ? 'stat warn' : 'stat', attrs: { 'data-stat': v.key } }, h('span', { class: 'stat-label' }, v.label), h('span', { class: 'stat-value' }, v.value)),
      ),
    ),
    goal ? h('div', { class: 'status-goal' }, `目的：${goal}`) : null,
  )
}

function renderMap(run: RunState, data: GameData): HTMLElement {
  const area = data.areas[run.area]
  if (!area) return windowBox('map')
  return windowBox(`map theme-${area.theme}`, groundCanvas(run, data))
}

function renderSpace(): HTMLElement {
  return windowBox('space', h('canvas', { class: 'space-canvas', attrs: { 'data-space': '', role: 'img', 'aria-label': '宇宙の様子' } }))
}

const HINTS: Readonly<Record<string, string>> = {
  explore: '矢印キーで歩く。人や物にぶつかると、話す・調べる。光る枠の場所が物語の続き。船に戻ると酸素を補給し、出航できる。',
  space: '↑で噴射、↓で逆噴射、←→で向きを変える。「！」の場所が目的地。近づいて Enter。M で船内へ。',
}

function renderMessage(run: RunState, notice: string | null): HTMLElement {
  const text = run.message ?? HINTS[run.mode.kind] ?? ''
  return windowBox('message', h('p', { attrs: { 'aria-live': 'polite' } }, text), notice ? h('p', { class: 'notice' }, notice) : null)
}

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

function renderControls(ctx: UiContext, run: RunState): HTMLElement {
  const free = !ctx.state.inventoryOpen
  const exploring = run.mode.kind === 'explore' && free
  const flying = run.mode.kind === 'space' && free
  const move = (dir: Dir) => () => ctx.actions.dispatch({ type: 'move', dir })
  const pad = (label: string, dir: Dir, cls: string): HTMLButtonElement =>
    button(label, move(dir), { class: `btn pad ${cls}`, disabled: !exploring, title: label })
  const dpad = flying
    ? h(
        'div',
        { class: 'dpad' },
        holdButton(ctx, '噴射', 'thrust', 'up'),
        holdButton(ctx, '←', 'left', 'left'),
        holdButton(ctx, '→', 'right', 'right'),
        holdButton(ctx, '逆噴射', 'reverse', 'down'),
      )
    : h('div', { class: 'dpad' }, pad('↑', 'up', 'up'), pad('←', 'left', 'left'), pad('→', 'right', 'right'), pad('↓', 'down', 'down'))
  return h(
    'div',
    { class: 'controls' },
    dpad,
    h(
      'div',
      { class: 'menu-buttons' },
      flying ? button('近づく（Enter）', () => ctx.actions.dispatch({ type: 'approach' }), { class: 'btn' }) : null,
      flying ? button('船内へ（M）', () => ctx.actions.dispatch({ type: 'shipMenu' }), { class: 'btn' }) : null,
      button('持ち物（I）', () => ctx.actions.toggleInventory(true), { class: 'btn', disabled: !(exploring || flying) }),
      button('記録を見る', () => ctx.actions.goto('records'), { class: 'btn', disabled: !(exploring || flying) }),
    ),
  )
}

function renderOverlay(ctx: UiContext, run: RunState): HTMLElement | null {
  switch (run.mode.kind) {
    case 'scene':
      return renderScene(ctx, run)
    case 'shop':
      return renderShop(ctx, run)
    case 'ending':
      return renderEnding(ctx, run)
    default:
      return ctx.state.inventoryOpen ? renderInventory(ctx, run) : null
  }
}

export function renderGame(ctx: UiContext): HTMLElement {
  const run = ctx.state.run
  if (!run) return h('div', { class: 'screen' }, button('タイトルへ', () => ctx.actions.backToTitle()))
  const inSpace = run.poi === null
  return h(
    'div',
    { class: 'screen game-screen' },
    renderStatus(run, ctx.data),
    h('div', { class: 'stage' }, inSpace ? renderSpace() : renderMap(run, ctx.data), renderOverlay(ctx, run)),
    renderMessage(run, ctx.state.notice),
    renderControls(ctx, run),
  )
}
