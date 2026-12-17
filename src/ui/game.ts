import type { GameData } from '../data/schema'
import { currentGoal } from '../engine/text'
import type { RunState } from '../engine/state'
import type { UiContext } from './app'
import { renderControls } from './controls'
import { byInput } from './device'
import { button, h, windowBox } from './dom'
import { attachStick } from './stickPad'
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

/** 地上の地図。スマホでは主人公の周りを拡大し、「全体」ボタンで地図全体と切り替える。タップした所へ歩く */
function renderMap(ctx: UiContext, run: RunState): HTMLElement {
  const area = ctx.data.areas[run.area]
  if (!area) return windowBox('map')
  const toggle = button('', () => ctx.actions.toggleWholeMap(), { class: 'btn tiny map-toggle' })
  toggle.hidden = true
  const canvas = groundCanvas(run, ctx.data, {
    wantWhole: ctx.state.wholeMap,
    onTap: (cell) => ctx.actions.walkTo(cell),
    onChoice: (choice) => {
      toggle.hidden = !choice.canToggle
      toggle.textContent = choice.mode === 'zoom' ? '全体を見る' : '拡大する'
    },
  })
  return windowBox(`map theme-${area.theme}`, canvas, toggle)
}

function renderSpace(ctx: UiContext): HTMLElement {
  const box = windowBox('space', h('canvas', { class: 'space-canvas', attrs: { 'data-space': '', role: 'img', 'aria-label': '宇宙の様子' } }))
  attachStick(box, (vector) => ctx.actions.stick(vector))
  return box
}

const HINTS: Readonly<Record<string, [string, string]>> = {
  explore: [
    '矢印キーで歩く。人や物にぶつかると、話す・調べる。光る枠の場所が物語の続き。船に戻ると酸素を補給し、出航できる。',
    '十字ボタンか、地図をタップして歩く。人や物をタップすると、話す・調べる。光る枠の場所が物語の続き。',
  ],
  space: [
    '↑で噴射、↓で逆噴射、←→で向きを変える。「！」の場所が目的地。近づいて Enter。M で船内へ。',
    '画面をなぞった向きへ船が進む。「！」の場所が目的地。近づいたら「近づく」。',
  ],
}

function renderMessage(run: RunState, notice: string | null): HTMLElement {
  const hint = HINTS[run.mode.kind]
  const text = run.message ?? (hint ? byInput(hint[0], hint[1]) : '')
  // スマホでは、知らせることがない間は伝言の欄を畳む
  const idle = run.message === null && notice === null
  return windowBox(idle ? 'message idle' : 'message', h('p', { attrs: { 'aria-live': 'polite' } }, text), notice ? h('p', { class: 'notice' }, notice) : null)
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
  const overlayKind = ctx.state.inventoryOpen && (run.mode.kind === 'explore' || run.mode.kind === 'space') ? 'inventory' : run.mode.kind
  return h(
    'div',
    { class: `screen game-screen mode-${overlayKind} ${inSpace ? 'in-space' : 'on-ground'}` },
    renderStatus(run, ctx.data),
    h('div', { class: 'stage' }, inSpace ? renderSpace(ctx) : renderMap(ctx, run), renderOverlay(ctx, run)),
    renderMessage(run, ctx.state.notice),
    renderControls(ctx, run),
  )
}
