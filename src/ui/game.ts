import type { GameData } from '../data/schema'
import { currentArea } from '../engine/area'
import { formatDays } from '../engine/clock'
import { currentGoal } from '../engine/text'
import { nodePlace } from '../engine/travel'
import type { RunState } from '../engine/state'
import type { UiContext } from './app'
import { isFree } from './appState'
import { renderControls } from './controls'
import { byInput } from './device'
import { button, h, windowBox } from './dom'
import { groundCanvas } from './art/ground'
import { renderCinema } from './cinemaView'
import { renderEnding } from './ending'
import { renderJournal } from './journal'
import { renderInventory, renderScene, renderShop } from './overlays'
import { renderRoute } from './route'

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

/** どこにいるか（地上なら寄港地の名前、宇宙なら船の名前も） */
function placeName(run: RunState, data: GameData): string {
  const place = nodePlace(run, data)
  const system = place ? data.systems[place.system] : undefined
  const where = `${system?.name ?? ''}・${place?.name ?? ''}`
  return run.landed ? where : `${where}　─　${run.setup.shipName}`
}

/** 船の時間と故郷の時間。光の速さに近い旅で、二つの時計がずれていく。 */
function renderClocks(run: RunState): HTMLElement {
  return h(
    'div',
    { class: 'clocks' },
    h('span', { class: 'clock' }, h('span', { class: 'stat-label' }, '船の時間'), h('span', { class: 'stat-value' }, formatDays(run.clock.ship))),
    h('span', { class: 'clock' }, h('span', { class: 'stat-label' }, '故郷の時間'), h('span', { class: 'stat-value' }, formatDays(run.clock.home))),
  )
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
    renderClocks(run),
    goal ? h('div', { class: 'status-goal' }, `目的：${goal}`) : null,
  )
}

/** 地上の地図。スマホでは主人公の周りを拡大し、「全体」ボタンで地図全体と切り替える。タップした所へ歩く */
function renderMap(ctx: UiContext, run: RunState): HTMLElement {
  const area = currentArea(run, ctx.data)
  if (!area) return windowBox('map')
  const toggle = button('', () => ctx.actions.toggleWholeMap(), { class: 'btn tiny map-toggle' })
  toggle.hidden = true
  const canvas = groundCanvas(run, ctx.data, {
    wantWhole: ctx.state.wholeMap,
    facing: ctx.state.facing,
    onTap: (cell) => ctx.actions.walkTo(cell),
    onChoice: (choice) => {
      toggle.hidden = !choice.canToggle
      toggle.textContent = choice.mode === 'zoom' ? '全体を見る' : '拡大する'
    },
  })
  return windowBox(`map theme-${area.theme}`, canvas, toggle)
}

const HINTS: Readonly<Record<string, [string, string]>> = {
  explore: [
    '矢印キーで歩く。人や物にぶつかると、話す・調べる。「！」の浮かぶ場所が物語の続き。船に戻ると酸素を補給し、出航できる。',
    '十字ボタンか、地図をタップして歩く。人や物をタップすると、話す・調べる。「！」の浮かぶ場所が物語の続き。',
  ],
  route: [
    '数字キーか行き先のボタンで、次の寄港地へ。燃料と、かかる時間を見比べて。L で降りる、M で船内へ。',
    '次の寄港地を選ぶ。燃料と、かかる時間を見比べて。',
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
      if (ctx.state.journalOpen) return renderJournal(ctx, run)
      return ctx.state.inventoryOpen ? renderInventory(ctx, run) : null
  }
}

export function renderGame(ctx: UiContext): HTMLElement {
  const run = ctx.state.run
  if (!run) return h('div', { class: 'screen' }, button('タイトルへ', () => ctx.actions.backToTitle()))
  const free = isFree(run)
  const shot = ctx.state.cinema[0]
  const overlayKind = shot ? 'cinema' : free && ctx.state.journalOpen ? 'journal' : free && ctx.state.inventoryOpen ? 'inventory' : run.mode.kind
  // 演出の間は、地図・航路図と場面の代わりに演出だけを映す
  const stage = shot ? [renderCinema(ctx, shot)] : [run.landed ? renderMap(ctx, run) : renderRoute(ctx, run), renderOverlay(ctx, run)]
  return h(
    'div',
    { class: `screen game-screen mode-${overlayKind} ${run.landed ? 'on-ground' : 'in-space'}` },
    renderStatus(run, ctx.data),
    h('div', { class: 'stage' }, ...stage),
    renderMessage(run, ctx.state.notice),
    renderControls(ctx, run),
  )
}
