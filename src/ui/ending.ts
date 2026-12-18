import type { GameData } from '../data/schema'
import { formatDays } from '../engine/clock'
import { castOfRun, recallCards, type ChoiceCard, type PersonCard, type RecallCard } from '../engine/recall'
import { buildContext, fill, renderPages } from '../engine/text'
import type { RunState } from '../engine/state'
import type { UiContext } from './app'
import { portraitCanvas, vignetteCanvas } from './art/pictures'
import { button, h } from './dom'
import { byInput } from './device'
import { overlay, renderPagesBox } from './overlays'
import { currentPages, pagerDone } from './pager'

function castRows(run: RunState, data: GameData): HTMLElement[] {
  const ctx = buildContext(run, data)
  return castOfRun(run, data)
    .filter((c) => run.met.includes(c.id))
    .map((c) => {
      const line = renderPages(c.epilogue, run, data)[0]
      return h(
        'li',
        {},
        h('div', { class: 'list-main' }, h('span', { class: 'item-name' }, fill(c.name, ctx)), h('span', { class: 'role' }, fill(c.role, ctx))),
        line ? h('div', { class: 'list-desc' }, line.text) : null,
      )
    })
}

/** 道中で寄り道した出来事と、その結び */
function detourRows(run: RunState, data: GameData): HTMLElement[] {
  return Object.entries(run.resolved).map(([eventId, outcomeId]) =>
    h('li', {}, h('span', { class: 'item-name' }, data.events[eventId]?.name ?? eventId), `　─　${data.outcomes[outcomeId]?.title ?? ''}`),
  )
}

/** 旅の記録の、船と時間の欄 */
function tripRows(run: RunState, data: GameData): HTMLElement[] {
  const pair = (label: string, value: string) => [h('dt', {}, label), h('dd', {}, value)]
  return [
    ...pair('職業', data.world.jobs.find((j) => j.id === run.setup.job)?.name ?? run.setup.job),
    ...pair('船', run.setup.shipName),
    ...pair('船の時間', formatDays(run.clock.ship)),
    ...pair('故郷の時間', formatDays(run.clock.home)),
  ]
}

function section(title: string, body: HTMLElement): HTMLElement {
  return h('section', { class: 'summary-section' }, h('h3', {}, title), body)
}

function renderSummary(ctx: UiContext, run: RunState, endingId: string): HTMLElement {
  const { data, state } = ctx
  const scenario = data.scenarios[run.setup.scenario]
  const ending = data.endings[endingId]
  const own = scenario?.endings.map((e) => e.id) ?? []
  const seen = own.filter((id) => state.records.endings[id]).length
  const people = castRows(run, data)
  const detours = detourRows(run, data)
  return overlay(
    'ending ending-summary',
    h('h2', { class: 'ending-title' }, `― ${ending?.title ?? ''} ―`),
    h('p', { class: 'hint' }, `${run.playerName}の旅　／　「${scenario?.name ?? ''}」`),
    h(
      'div',
      { class: 'summary-scroll' },
      section(
        'あなたが選んだこと',
        run.log.length === 0 ? h('p', { class: 'hint' }, '（記すほどの選択はなかった）') : h('ol', { class: 'log-list' }, run.log.map((l) => h('li', {}, l.text))),
      ),
      section('出会った人々', people.length === 0 ? h('p', { class: 'hint' }, '（誰とも深く関わらなかった）') : h('ul', { class: 'list' }, people)),
      section('道中の寄り道', detours.length === 0 ? h('p', { class: 'hint' }, '（寄り道はしなかった）') : h('ul', { class: 'list' }, detours)),
      section('この旅', h('dl', { class: 'summary' }, tripRows(run, data))),
    ),
    h('p', { class: 'hint' }, `この依頼で見た結末：${seen} / ${own.length}`),
    button('タイトルへ', () => ctx.actions.backToTitle(), { class: 'btn choice' }),
  )
}

function choiceCard(ctx: UiContext, run: RunState, card: ChoiceCard): HTMLElement {
  const { entry } = card
  return h(
    'div',
    { class: 'recall-card' },
    vignetteCanvas(entry, ctx.data, run.seed, run.setup.outfit),
    entry.quote ? h('p', { class: 'recall-quote' }, entry.quote) : null,
    entry.choice ? h('p', { class: 'recall-choice' }, `▶ ${entry.choice}`) : null,
    h('p', { class: 'recall-text' }, entry.text),
    entry.side ? h('p', { class: 'recall-tag' }, '― 道中の寄り道 ―') : null,
  )
}

function personCard(card: PersonCard): HTMLElement {
  return h(
    'div',
    { class: 'recall-card recall-person' },
    portraitCanvas(card),
    h('p', { class: 'recall-name' }, card.name, h('span', { class: 'role' }, `　${card.role}`)),
    card.left ? h('p', { class: 'recall-tag' }, '― 旅の途中で去った ―') : null,
    card.line ? h('p', { class: 'recall-text' }, card.line) : null,
  )
}

/** 回想（走馬灯）：選んだことと、出会った人々を1枚ずつ */
function renderRecall(ctx: UiContext, run: RunState, cards: readonly RecallCard[]): HTMLElement {
  const index = ctx.state.recall
  const card = cards[index] as RecallCard
  const heading = card.kind === 'choice' ? 'あなたが選んだこと' : '出会った人々'
  return overlay(
    'ending recall',
    h('h2', { class: 'recall-heading' }, `― ${heading} ―`),
    h(
      'div',
      { class: 'recall-stage', attrs: { 'aria-live': 'polite' }, onClick: () => ctx.actions.advance() },
      card.kind === 'choice' ? choiceCard(ctx, run, card) : personCard(card),
    ),
    h('p', { class: 'hint read-hint' }, `${index + 1} / ${cards.length}　`, byInput('クリック・Enter で次へ', 'タップで次へ')),
  )
}

export function renderEnding(ctx: UiContext, run: RunState): HTMLElement {
  if (run.mode.kind !== 'ending') return h('div')
  if (ctx.state.endingSummary) return renderSummary(ctx, run, run.mode.ending)
  const cards = recallCards(run, ctx.data)
  if (ctx.state.recall < cards.length) return renderRecall(ctx, run, cards)
  const ending = ctx.data.endings[run.mode.ending]
  const pages = currentPages(run, ctx.data)
  const done = pagerDone(ctx.state, pages.length)
  return overlay(
    'ending',
    h('h2', { class: 'ending-title' }, `― ${ending?.title ?? ''} ―`),
    renderPagesBox(ctx, pages),
    done
      ? h('div', { class: 'choices' }, button('旅の記録を見る', () => ctx.actions.showSummary(), { class: 'btn choice' }))
      : h('p', { class: 'hint read-hint' }, byInput('クリック・Enter で進む', 'タップで進む')),
  )
}
