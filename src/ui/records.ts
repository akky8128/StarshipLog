import type { GameData } from '../data/schema'
import type { Records } from '../engine/records'
import type { UiContext } from './app'
import { button, h, windowBox } from './dom'

const UNKNOWN = '？？？'

function section(title: string, ...children: (HTMLElement | null)[]): HTMLElement {
  return h('section', { class: 'record-section' }, h('h2', {}, title), ...children)
}

/** 依頼（シナリオ）ごとの、見た結末 */
function scenarioSection(data: GameData, records: Records, id: string): HTMLElement | null {
  const scenario = data.scenarios[id]
  if (!scenario) return null
  const played = records.scenarios.includes(id)
  const seen = scenario.endings.filter((e) => records.endings[e.id]).length
  return section(
    played ? `${scenario.name}（結末 ${seen} / ${scenario.endings.length}）` : `${UNKNOWN}（まだ受けていない依頼）`,
    played ? h('p', { class: 'list-desc' }, scenario.tagline) : null,
    played
      ? h(
          'ul',
          { class: 'record-list columns' },
          scenario.endings.map((e) => {
            const count = records.endings[e.id]
            return h('li', { class: count ? '' : 'unknown' }, count ? `${e.title}（${count}回）` : UNKNOWN)
          }),
        )
      : null,
  )
}

/** 道中の出来事と、見た結び */
function eventSection(data: GameData, records: Records): HTMLElement | null {
  const events = Object.values(data.events)
  if (events.length === 0) return null
  return section(
    '道中の出来事',
    h(
      'ul',
      { class: 'record-list' },
      events.map((ev) => {
        const seen = ev.outcomes.filter((o) => records.outcomes.includes(o.id))
        if (seen.length === 0) return h('li', { class: 'unknown' }, `${UNKNOWN}（結び 0 / ${ev.outcomes.length}）`)
        return h('li', {}, h('strong', {}, ev.name), `（結び ${seen.length} / ${ev.outcomes.length}）`, h('div', { class: 'list-desc' }, seen.map((o) => o.title).join('　／　')))
      }),
    ),
  )
}

function systemSection(data: GameData, records: Records): HTMLElement {
  return section(
    '訪れた星系',
    h(
      'ul',
      { class: 'record-list columns' },
      Object.values(data.systems).map((s) =>
        records.systems.includes(s.id) ? h('li', {}, h('strong', {}, s.name), h('div', { class: 'list-desc' }, s.desc)) : h('li', { class: 'unknown' }, UNKNOWN),
      ),
    ),
  )
}

function recentSection(data: GameData, records: Records): HTMLElement | null {
  if (records.recent.length === 0) return null
  const jobName = (id: string) => data.world.jobs.find((j) => j.id === id)?.name ?? id
  return section(
    '最近の旅',
    h(
      'ul',
      { class: 'record-list' },
      records.recent.map((r) =>
        h('li', {}, `${r.date}　${r.name}（${jobName(r.job)}）：${data.scenarios[r.scenario]?.name ?? r.scenario}　→　${data.endings[r.ending]?.title ?? r.ending}`),
      ),
    ),
  )
}

export function renderRecords(ctx: UiContext): HTMLElement {
  const { data, state, actions } = ctx
  const { records } = state
  const inRun = state.run !== null && state.run.mode.kind !== 'ending'
  const confirm =
    state.confirm === 'clearRecords'
      ? h(
          'div',
          { class: 'confirm' },
          h('p', {}, 'すべての記録を消します。元には戻せません。よろしいですか？'),
          button('消す', () => actions.clearRecords(), { class: 'btn small' }),
          button('やめる', () => actions.askConfirm(null), { class: 'btn small' }),
        )
      : null
  return h(
    'div',
    { class: 'screen records-screen' },
    windowBox(
      'records',
      h('h1', {}, '航海の記録'),
      h('p', {}, `旅に出た回数：${records.runs}回`),
      ...Object.keys(data.scenarios).map((id) => scenarioSection(data, records, id)),
      eventSection(data, records),
      systemSection(data, records),
      recentSection(data, records),
      h(
        'div',
        { class: 'row' },
        button(inRun ? '旅に戻る' : 'タイトルへ', () => actions.goto(inRun ? 'game' : 'title'), { class: 'btn choice' }),
        inRun ? null : button('記録を消す', () => actions.askConfirm('clearRecords'), { class: 'btn small danger' }),
      ),
      confirm,
    ),
  )
}
