import { formatDays } from '../engine/clock'
import { buildContext, fill } from '../engine/text'
import type { RunState } from '../engine/state'
import type { UiContext } from './app'
import { button, h } from './dom'
import { overlay } from './overlays'

/** 航海日誌：旅で知った背景（世界・星系・人の事情）。新しく記したものほど上に。 */
export function renderJournal(ctx: UiContext, run: RunState): HTMLElement {
  const text = buildContext(run, ctx.data)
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
    notes.length === 0
      ? h('p', {}, 'まだ何も記していない。')
      : h(
          'div',
          { class: 'journal-scroll' },
          notes.map((n) => h('section', { class: 'journal-entry' }, h('h3', {}, fill(n.title, text)), n.text.map((line) => h('p', {}, fill(line, text))))),
        ),
    button('閉じる', () => ctx.actions.toggleJournal(false), { class: 'btn choice' }),
  )
}

