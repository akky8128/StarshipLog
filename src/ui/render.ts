import { sanitizeName, MAX_NAME_LENGTH } from '../engine/run'
import type { UiContext } from './app'
import { button, h, windowBox } from './dom'
import { renderGame } from './game'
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
    h('p', { class: 'subtitle' }, '宇宙SF テキストRPG　第2版'),
    h('p', { class: 'tagline' }, '旅に出るたび、別の物語が始まる。'),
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
  const start = button('出発する', () => actions.startRun(), {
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

export function renderScreen(ctx: UiContext): HTMLElement {
  switch (ctx.state.screen) {
    case 'name':
      return renderName(ctx)
    case 'records':
      return renderRecords(ctx)
    case 'game':
      return renderGame(ctx)
    default:
      return renderTitle(ctx)
  }
}
