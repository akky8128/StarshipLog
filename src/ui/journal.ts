import { starChart } from '../engine/chart'
import { formatDays } from '../engine/clock'
import { visitedPlaces, visitedSystems } from '../engine/records'
import { nodePlace } from '../engine/route'
import { buildContext, fill } from '../engine/text'
import type { RunState } from '../engine/state'
import type { UiContext } from './app'
import { renderCharts, tabs } from './chartView'
import { button, h } from './dom'
import { overlay } from './overlays'

/** 航海日誌：旅で知った背景（世界・星系・人の事情）。新しく記したものほど上に。 */
export function renderJournal(ctx: UiContext, run: RunState): HTMLElement {
  const text = buildContext(run, ctx.data)
  const here = nodePlace(run, ctx.data)?.system ?? null
  const notes = [...run.notes]
    .reverse()
    .flatMap((id) => {
      const note = ctx.data.notes[id]
      return note ? [note] : []
    })
  return overlay(
    'journal',
    h('h2', {}, '航海日誌'),
    h('p', { class: 'hint' }, `${run.setup.shipName}　船の時間 ${formatDays(run.clock.ship)}／故郷の時間 ${formatDays(run.clock.home)}`),
    tabs([
      {
        label: '記したこと',
        body: h(
          'div',
          { class: 'journal-scroll' },
          notes.length === 0
            ? h('p', {}, 'まだ何も記していない。')
            : notes.map((n) => h('section', { class: 'journal-entry' }, h('h3', {}, fill(n.title, text)), n.text.map((line) => h('p', {}, fill(line, text))))),
        ),
      },
      {
        // 今回の旅で訪れた所だけを描く
        label: '星図',
        body: h('div', { class: 'journal-scroll' }, renderCharts(ctx.data, starChart(ctx.data, { systems: visitedSystems(run), places: visitedPlaces(run) }, false), here)),
      },
    ]),
    button('閉じる', () => ctx.actions.toggleJournal(false), { class: 'btn choice' }),
  )
}

