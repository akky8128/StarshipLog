import { systemLabel } from '../engine/names'
import type { GameData } from '../data/schema'
import { formatDays } from '../engine/clock'
import { leaveBlock, nodePlace, travelOptions, type TravelOption } from '../engine/travel'
import type { RunState } from '../engine/state'
import type { UiContext } from './app'
import { routeCanvas } from './art/routeMap'
import { byInput } from './device'
import { button, h, windowBox } from './dom'

const KIND_NAMES: Readonly<Record<string, string>> = { planet: '惑星', station: 'ステーション', wreck: '残骸' }

/** 移動にかかる燃料と時間の一行。星系を渡るときは故郷の時間も書く。 */
export function legText(option: TravelOption): string {
  const { leg } = option
  const time = leg.jump ? `船 ${formatDays(leg.shipDays)}／故郷 ${formatDays(leg.homeDays)}` : `${formatDays(leg.shipDays)}`
  return `燃料 ${leg.fuel}　${time}`
}

function tags(option: TravelOption, data: GameData): string {
  const system = data.systems[option.node.system]?.name ?? ''
  const where = option.leg.jump ? `${systemLabel(system)}へ ${option.leg.ly}光年` : systemLabel(system)
  const marks = [option.node.stop ? '目的地' : null, option.node.event ? '寄り道' : null].filter(Boolean)
  return [where, KIND_NAMES[option.node.kind] ?? '', ...marks].filter((t) => t !== '').join('・')
}

/** 行き先1つ分。危険な航路なら「迂回する」「突っ切る」の2つのボタン。 */
function optionRow(ctx: UiContext, option: TravelOption, index: number): HTMLElement {
  const go = (through: boolean) => () => ctx.actions.dispatch({ type: 'travel', to: option.node.id, through })
  const { hazard } = option
  const disabled = option.blocked !== null
  const buttons = hazard
    ? [
        button(`迂回する（燃料+${hazard.detour.fuel}・+${hazard.detour.days}日）`, go(false), { class: 'btn small', disabled: disabled || !option.canDetour }),
        button(`突っ切る（HP-${option.throughHp}）`, go(true), { class: 'btn small', disabled }),
      ]
    : [button('ここへ向かう', go(false), { class: 'btn small', disabled })]
  return h(
    'li',
    { class: disabled ? 'route-option blocked' : 'route-option' },
    h('div', { class: 'list-main' }, h('span', { class: 'route-num' }, `${index + 1}`), h('span', { class: 'item-name' }, option.place.name), h('span', { class: 'role' }, tags(option, ctx.data))),
    h('div', { class: 'list-desc' }, option.place.desc),
    h('div', { class: 'route-cost' }, legText(option)),
    hazard ? h('div', { class: 'route-hazard' }, `⚠ この航路には${hazard.name}がある`) : null,
    option.blocked ? h('div', { class: 'route-hazard' }, option.blocked) : null,
    h('div', { class: 'row' }, buttons),
  )
}

function header(run: RunState, data: GameData): HTMLElement {
  const place = nodePlace(run, data)
  const system = place ? data.systems[place.system] : undefined
  return h('p', { class: 'route-here' }, `${systemLabel(system?.name ?? '')}　${place?.name ?? ''}の軌道上`)
}

/** 航路図：次の寄港地を選ぶ。まだ出られない時は、その理由と「降りる」だけを出す。 */
export function renderRoute(ctx: UiContext, run: RunState): HTMLElement {
  const block = leaveBlock(run, ctx.data)
  const options = travelOptions(run, ctx.data)
  const free = run.mode.kind === 'route' && !ctx.state.inventoryOpen && !ctx.state.journalOpen
  const body = !free
    ? null
    : block
    ? h('p', { class: 'route-block' }, block)
    : options.length === 0
      ? h('p', { class: 'route-block' }, 'この先に航路はない。')
      : h('ul', { class: 'list route-list' }, options.map((o, i) => optionRow(ctx, o, i)))
  return windowBox(
    'route',
    routeCanvas(run, ctx.data),
    h(
      'div',
      { class: 'route-panel' },
      header(run, ctx.data),
      body,
      free
        ? h(
            'div',
            { class: 'row route-actions' },
            button(byInput('降りる（L）', '降りる'), () => ctx.actions.dispatch({ type: 'land' }), { class: 'btn' }),
            button(byInput('船内へ（M）', '船内へ'), () => ctx.actions.dispatch({ type: 'shipMenu' }), { class: 'btn' }),
          )
        : null,
    ),
  )
}
