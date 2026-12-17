import type { GameData } from '../data/schema'
import { pickName } from '../engine/picks'
import type { Records } from '../engine/records'
import type { UiContext } from './app'
import { button, h, windowBox } from './dom'

const UNKNOWN = '？？？'

function section(title: string, ...children: (HTMLElement | null)[]): HTMLElement {
  return h('section', { class: 'record-section' }, h('h2', {}, title), ...children)
}

/** 物語ごとの結末と、判明した秘密（正体など） */
function storySection(data: GameData, records: Records, storyId: string): HTMLElement {
  const story = data.stories[storyId]
  if (!story) return h('div')
  const played = records.stories.includes(storyId)
  const seen = story.endings.filter((e) => records.endings[e.id]).length
  const secrets = Object.entries(story.picks).flatMap(([key, options]) =>
    options.map((o) => (records.learned.includes(`${key}:${o.id}`) ? h('li', {}, h('strong', {}, o.name), o.desc ? h('div', { class: 'list-desc' }, o.desc) : null) : h('li', { class: 'unknown' }, UNKNOWN))),
  )
  return section(
    played ? `${story.name}（結末 ${seen} / ${story.endings.length}）` : `${UNKNOWN}（まだ遊んでいない物語）`,
    played ? h('p', { class: 'list-desc' }, story.tagline) : null,
    played
      ? h(
          'ul',
          { class: 'record-list columns' },
          story.endings.map((e) => {
            const count = records.endings[e.id]
            return h('li', { class: count ? '' : 'unknown' }, count ? `${e.title}（${count}回）` : UNKNOWN)
          }),
        )
      : null,
    played && secrets.length > 0 ? h('ul', { class: 'record-list' }, secrets) : null,
  )
}

function alienSection(data: GameData, records: Records): HTMLElement {
  return section(
    '異星の存在の図鑑',
    h(
      'ul',
      { class: 'record-list' },
      data.world.aliens.map((a) =>
        records.aliens.includes(a.id)
          ? h('li', {}, h('strong', {}, a.name), h('div', { class: 'list-desc' }, a.ecology), h('div', { class: 'list-desc' }, `禁忌：${a.taboo}`))
          : h('li', { class: 'unknown' }, UNKNOWN),
      ),
    ),
  )
}

function recentSection(data: GameData, records: Records): HTMLElement | null {
  if (records.recent.length === 0) return null
  return section(
    '最近の旅',
    h(
      'ul',
      { class: 'record-list' },
      records.recent.map((r) => h('li', {}, `${r.date}　${r.name}：${data.stories[r.story]?.name ?? r.story}　→　${data.endings[r.ending]?.title ?? r.ending}`)),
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
  const histories = data.world.histories.map((hi) => (records.histories.includes(hi.id) ? pickName(data, '', 'history', hi.id) : UNKNOWN))
  return h(
    'div',
    { class: 'screen records-screen' },
    windowBox(
      'records',
      h('h1', {}, '航海の記録'),
      h('p', {}, `旅に出た回数：${records.runs}回`),
      ...Object.keys(data.stories).map((id) => storySection(data, records, id)),
      alienSection(data, records),
      section('知った時代', h('ul', { class: 'record-list' }, histories.map((n) => h('li', { class: n === UNKNOWN ? 'unknown' : '' }, n)))),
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
