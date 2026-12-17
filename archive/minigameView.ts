import { buildContext, fill } from '../engine/text'
import type { RunState } from '../engine/state'
import { CIPHER_SYMBOLS, CODE_LENGTH } from '../minigames/cipher'
import type { CipherState, PilotState, RepairState } from '../minigames/types'
import type { UiContext } from './app'
import { button, h, windowBox } from './dom'

const PILOT_VIEW_ROWS = 5
const DEFAULT_REPAIR_LABELS = ['生命維持', '推進', '船体']

function symbols(list: readonly number[]): string {
  return list.map((s) => CIPHER_SYMBOLS[s] ?? '？').join(' ')
}

function renderCipher(ctx: UiContext, game: CipherState): HTMLElement {
  const input = ctx.state.cipherInput
  const playing = game.status === 'playing'
  const slots = Array.from({ length: CODE_LENGTH }, (_, i) => {
    const s = input[i]
    return h('span', { class: 'slot' }, s === undefined ? '・' : (CIPHER_SYMBOLS[s] ?? '？'))
  })
  return h(
    'div',
    { class: 'cipher' },
    h('p', { class: 'hint' }, '4つの記号の並びを当てよ。同じ記号が2度出ることもある。\n● 記号も位置も正しい　○ 記号だけ正しい'),
    game.hint
      ? h('p', { class: 'clue' }, `なぜか、${game.hint.position + 1}番目の記号が「${CIPHER_SYMBOLS[game.hint.symbol] ?? ''}」だとわかる……`)
      : null,
    h(
      'ol',
      { class: 'cipher-history' },
      game.history.map((g) =>
        h('li', {}, h('span', { class: 'guess' }, symbols(g.guess)), h('span', { class: 'feedback' }, '●'.repeat(g.exact) + '○'.repeat(g.near))),
      ),
    ),
    playing ? h('div', { class: 'slots' }, slots) : null,
    playing
      ? h(
          'div',
          { class: 'symbol-pad' },
          CIPHER_SYMBOLS.map((sym, i) =>
            button(`${sym}`, () => ctx.actions.setCipherInput([...input, i]), {
              class: 'btn symbol',
              disabled: input.length >= CODE_LENGTH,
              title: `${i + 1}キー`,
            }),
          ),
        )
      : null,
    playing
      ? h(
          'div',
          { class: 'row' },
          button('消す', () => ctx.actions.setCipherInput(input.slice(0, -1)), { class: 'btn small', disabled: input.length === 0 }),
          button('送信', () => ctx.actions.dispatch({ type: 'cipherGuess', guess: input }), {
            class: 'btn small',
            disabled: input.length < CODE_LENGTH,
          }),
        )
      : h('p', {}, `正解は　${symbols(game.code)}`),
    h('p', { class: 'hint' }, `残り ${game.attemptsLeft} 回`),
  )
}

function renderPilot(ctx: UiContext, game: PilotState): HTMLElement {
  const ahead = game.rows.slice(game.turn, game.turn + PILOT_VIEW_ROWS)
  const lines = [...ahead].reverse().map((row) =>
    h('div', { class: 'lane-row' }, row.map((blocked) => h('span', { class: blocked ? 'cell danger' : 'cell' }, blocked ? '◆' : '・'))),
  )
  const shipRow = h(
    'div',
    { class: 'lane-row ship-row' },
    Array.from({ length: game.lanes }, (_, i) => h('span', { class: i === game.lane ? 'cell me' : 'cell' }, i === game.lane ? '▲' : '　')),
  )
  const playing = game.status === 'playing'
  const step = (delta: -1 | 0 | 1) => () => ctx.actions.dispatch({ type: 'pilotStep', delta })
  return h(
    'div',
    { class: 'pilot' },
    h('p', { class: 'hint' }, '◆を避けて進め。← → で左右へ、↓でそのまま。'),
    h('div', { class: 'lanes' }, lines, shipRow),
    h('p', {}, `被弾 ${game.hits} / 耐えられる回数 ${game.shields}　　残り ${game.rows.length - game.turn}`),
    playing
      ? h(
          'div',
          { class: 'row' },
          button('← 左へ', step(-1), { class: 'btn small' }),
          button('↓ そのまま', step(0), { class: 'btn small' }),
          button('右へ →', step(1), { class: 'btn small' }),
        )
      : null,
  )
}

function renderRepair(ctx: UiContext, game: RepairState, labels: readonly string[]): HTMLElement {
  const alloc = ctx.state.repairAlloc.length === game.systems.length ? ctx.state.repairAlloc : game.systems.map(() => 0)
  const used = alloc.reduce((a, b) => a + b, 0)
  const damage = game.schedule[game.round] ?? []
  const playing = game.status === 'playing'
  const change = (i: number, d: number) => () =>
    ctx.actions.setRepairAlloc(alloc.map((a, j) => (j === i ? Math.max(0, a + d) : a)))
  return h(
    'div',
    { class: 'repair' },
    h('p', { class: 'hint' }, '次の衝撃に備えて、部品を振り分けよ。どれか1つでも0になると失敗。'),
    h(
      'ul',
      { class: 'systems' },
      game.systems.map((level, i) =>
        h(
          'li',
          {},
          h('span', { class: 'sys-name' }, labels[i] ?? ''),
          h('span', { class: level <= 1 ? 'bar warn' : 'bar' }, '■'.repeat(Math.max(0, level)) + '□'.repeat(Math.max(0, game.maxLevel - level))),
          playing ? h('span', { class: 'incoming' }, (damage[i] ?? 0) > 0 ? `衝撃 -${damage[i]}` : '―') : null,
          playing
            ? h(
                'span',
                { class: 'alloc' },
                button('－', change(i, -1), { class: 'btn tiny', disabled: (alloc[i] ?? 0) === 0 }),
                h('span', { class: 'alloc-n' }, `+${alloc[i] ?? 0}`),
                button('＋', change(i, 1), { class: 'btn tiny', disabled: used >= game.parts }),
              )
            : null,
        ),
      ),
    ),
    playing ? h('p', {}, `部品 ${game.parts - used} / ${game.parts}　　第${game.round + 1}波 / ${game.schedule.length}`) : null,
    playing ? button('決定', () => ctx.actions.dispatch({ type: 'repairApply', alloc }), { class: 'btn small' }) : null,
  )
}

export function renderMinigame(ctx: UiContext, run: RunState): HTMLElement {
  if (run.mode.kind !== 'minigame') return h('div')
  const { spec, game } = run.mode
  const fillCtx = buildContext(run, ctx.data)
  const labels = (spec.labels ?? DEFAULT_REPAIR_LABELS).map((l) => fill(l, fillCtx))
  const body =
    game.kind === 'cipher' ? renderCipher(ctx, game) : game.kind === 'pilot' ? renderPilot(ctx, game) : renderRepair(ctx, game, labels)
  const result =
    game.status === 'playing'
      ? null
      : h(
          'div',
          { class: 'result' },
          h('p', { class: game.status === 'won' ? 'won' : 'lost' }, game.status === 'won' ? '成功！' : '失敗……'),
          button('続ける', () => ctx.actions.dispatch({ type: 'minigameDone' }), { class: 'btn choice' }),
        )
  return h(
    'div',
    { class: 'overlay minigame', attrs: { role: 'dialog', 'aria-modal': 'true' } },
    windowBox('dialog', h('h2', {}, fill(spec.title, fillCtx)), body, result),
  )
}
