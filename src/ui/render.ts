import type { GameData } from '../data/schema'
import type { FixedStop, Scenario } from '../data/schemaStory'
import { lastScenario } from '../engine/records'
import { offerScenarios, sanitizeName, MAX_NAME_LENGTH } from '../engine/run'
import type { UiContext } from './app'
import { button, h, windowBox } from './dom'
import { renderGame } from './game'
import { renderOutfit } from './outfit'
import { renderRecords } from './records'

export const GAME_TITLE = 'Starship Log'

function notice(ctx: UiContext): HTMLElement | null {
  return ctx.state.notice ? h('p', { class: 'notice' }, ctx.state.notice) : null
}

function renderTitle(ctx: UiContext): HTMLElement {
  const { actions, state, hasSave } = ctx
  const confirming = state.confirm === 'newGame'
  const menu = confirming
    ? windowBox(
        'menu',
        h('p', {}, '続きのデータは消えてしまいます。'),
        h('p', {}, 'はじめから遊びますか？'),
        button('はい', () => actions.goto('name'), { class: 'btn choice' }),
        button('いいえ', () => actions.askConfirm(null), { class: 'btn choice' }),
      )
    : windowBox(
        'menu',
        button('はじめから', () => (hasSave ? actions.askConfirm('newGame') : actions.goto('name')), { class: 'btn choice' }),
        hasSave ? button('つづきから', () => actions.continueRun(), { class: 'btn choice' }) : null,
        button('航海の記録', () => actions.goto('records'), { class: 'btn choice' }),
      )
  return h(
    'div',
    { class: 'screen title-screen' },
    h('div', { class: 'stars', attrs: { 'aria-hidden': 'true' } }),
    h('h1', { class: 'game-title' }, GAME_TITLE),
    h('p', { class: 'subtitle' }, '宇宙SF テキストRPG　第3版'),
    h('p', { class: 'tagline' }, '星々のあいだを渡り、どこかへ向かい、また帰る。'),
    menu,
    notice(ctx),
    h('p', { class: 'records-line' }, `これまでの旅：${state.records.runs}回`),
  )
}

function renderName(ctx: UiContext): HTMLElement {
  const { actions, state } = ctx
  const input = h('input', {
    class: 'name-input',
    attrs: { type: 'text', maxlength: String(MAX_NAME_LENGTH), placeholder: 'なまえ', 'aria-label': '主人公の名前', autocomplete: 'off' },
  })
  input.value = state.nameDraft
  input.addEventListener('input', () => actions.setNameDraft(input.value))
  input.addEventListener('keydown', (e) => {
    // 日本語入力の確定の Enter では出発しない（Safari は keyCode 229 で知らせる）
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return
    // Enter が次の画面の選択肢ボタンまで届かないようにする
    e.preventDefault()
    actions.startRun()
  })
  input.setAttribute('data-autofocus', '')
  const start = button('決める', () => actions.startRun(), {
    class: 'btn choice',
    disabled: sanitizeName(state.nameDraft).length === 0,
  })
  start.setAttribute('data-start', '')
  return h(
    'div',
    { class: 'screen name-screen' },
    windowBox(
      'name-box',
      h('p', {}, 'あなたの名前を教えてください。'),
      h('p', { class: 'hint' }, `（${MAX_NAME_LENGTH}文字まで。名前を決めないと出発できません）`),
      h('div', { class: 'name-row' }, input, button('サイコロ', () => actions.rollName(), { class: 'btn dice', title: 'ランダムに決める' })),
      h('div', { class: 'row' }, start, button('もどる', () => actions.goto('title'), { class: 'btn choice' })),
    ),
  )
}

/** 依頼の行き先（出発地 → 目的地）。往復なら「往復」と書く。 */
function routeLine(scenario: Scenario, data: GameData): string {
  const fixed = scenario.route.flatMap((r): FixedStop[] => ('stop' in r ? [r] : []))
  const first = fixed[0]
  const last = fixed[fixed.length - 1]
  const name = (r: FixedStop | undefined): string => (r ? `${data.places[r.place]?.name ?? ''}（${data.systems[r.system]?.name ?? ''}）` : '')
  return scenario.kind === 'roundtrip' ? `${name(first)} ⇄ 往復` : `${name(first)} → ${name(last)}`
}

function bonusText(ctx: UiContext, jobId: string): string {
  const job = ctx.data.world.jobs.find((j) => j.id === jobId)
  const b = job?.bonus
  const items = Object.entries(b?.items ?? {}).map(([id, n]) => `${ctx.data.items[id]?.name ?? id}×${n}`)
  const parts = [b?.money ? `お金+${b.money}` : null, b?.fuel ? `燃料+${b.fuel}` : null, ...items].filter(Boolean)
  return parts.length > 0 ? `旅の支度：${parts.join('、')}` : ''
}

/** 職業が決まり、それに合う依頼を3つから選ぶ */
function renderJob(ctx: UiContext): HTMLElement {
  const { state, data, actions } = ctx
  const pending = state.pending
  if (!pending) return renderName(ctx)
  const job = data.world.jobs.find((j) => j.id === pending.job)
  const offers = offerScenarios(pending.seed, data, pending.job, lastScenario(state.records))
  return h(
    'div',
    { class: 'screen job-screen' },
    windowBox(
      'job-box',
      h('p', {}, `${pending.name}の職業は……`),
      h('h2', { class: 'job-name' }, job?.name ?? ''),
      h('p', { class: 'list-desc' }, job?.desc ?? ''),
      h('p', { class: 'hint' }, bonusText(ctx, pending.job)),
      h('h3', {}, '依頼を1つ選んでください'),
      h(
        'ul',
        { class: 'list offer-list' },
        offers.map((sc) =>
          h(
            'li',
            { class: 'offer' },
            h('div', { class: 'list-main' }, h('span', { class: 'item-name' }, sc.name), h('span', { class: 'role' }, routeLine(sc, data))),
            h('div', { class: 'list-desc' }, sc.tagline),
            button('この依頼を受ける', () => actions.pickScenario(sc.id), { class: 'btn small' }),
          ),
        ),
      ),
      notice(ctx),
      h('div', { class: 'row' }, button('服装を選び直す', () => actions.goto('outfit'), { class: 'btn choice' }), button('名前を決め直す', () => actions.goto('name'), { class: 'btn choice' })),
    ),
  )
}

export function renderScreen(ctx: UiContext): HTMLElement {
  switch (ctx.state.screen) {
    case 'name':
      return renderName(ctx)
    case 'outfit':
      return ctx.state.pending ? renderOutfit(ctx) : renderName(ctx)
    case 'job':
      return renderJob(ctx)
    case 'records':
      return renderRecords(ctx)
    case 'game':
      return renderGame(ctx)
    default:
      return renderTitle(ctx)
  }
}
