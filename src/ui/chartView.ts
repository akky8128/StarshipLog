import type { GameData } from '../data/gameData'
import type { ChartPlace, ChartSystem } from '../engine/chart'
import { REDRAW, orbitCanvas, starChartCanvas } from './art/chart'
import { button, h } from './dom'

// 星図と軌道図に、名前と説明の一覧を添えて並べる。

const UNKNOWN = '？'

function placeItem(place: ChartPlace): HTMLElement {
  const rank = `恒星から${place.rank}番目の軌道`
  if (!place.known) return h('li', { class: 'unknown' }, `${UNKNOWN}　（${rank}）`)
  return h('li', {}, h('strong', {}, place.name ?? UNKNOWN), `　${rank}`, h('div', { class: 'list-desc' }, place.desc ?? ''))
}

function systemBlock(system: ChartSystem): HTMLElement {
  const where = system.ly === 0 ? '故郷の星系' : `太陽系から ${system.ly}光年`
  return h(
    'section',
    { class: `chart-system${system.known ? '' : ' unknown'}` },
    h('h3', {}, system.name ?? UNKNOWN, h('span', { class: 'chart-ly' }, `　${where}`)),
    system.desc ? h('p', { class: 'list-desc' }, system.desc) : null,
    orbitCanvas(system),
    h('ul', { class: 'record-list chart-places' }, system.places.map(placeItem)),
  )
}

/** 星図と、星系ごとの軌道図。here は今いる星系 */
export function renderCharts(data: GameData, systems: readonly ChartSystem[], here: string | null): HTMLElement {
  if (systems.length === 0) return h('p', {}, 'まだどこにも降り立っていない。')
  return h('div', { class: 'charts' }, starChartCanvas(systems, Object.values(data.systems), here), systems.map(systemBlock))
}

/** 見出しのボタンで、いくつかの面を切り替える（最初の面を開いておく） */
export function tabs(panes: readonly { readonly label: string; readonly body: HTMLElement }[]): HTMLElement {
  const bodies = panes.map((pane) => h('div', { class: 'tab-pane', attrs: { role: 'tabpanel' } }, pane.body))
  const show = (i: number): void => {
    bodies.forEach((b, j) => b.toggleAttribute('hidden', j !== i))
    buttons.forEach((b, j) => b.setAttribute('aria-selected', String(j === i)))
  }
  const buttons: HTMLButtonElement[] = panes.map((pane, i) => {
    const b = button(pane.label, () => show(i), { class: 'btn small tab' })
    // 開いた面の絵を、すぐにその幅で描き直す
    b.addEventListener('click', () => bodies[i]?.querySelectorAll('canvas').forEach((c) => c.dispatchEvent(new Event(REDRAW))))
    b.setAttribute('role', 'tab')
    return b
  })
  show(0)
  return h('div', { class: 'tabs' }, h('div', { class: 'tab-list', attrs: { role: 'tablist' } }, buttons), bodies)
}
