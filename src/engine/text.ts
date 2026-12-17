import type { GameData, Segment, Variant } from '../data/schema'
import { check } from './conditions'
import { pickName } from './picks'
import type { RunState } from './state'

/** 文章中で使える差し込み語。{name} や {place:beatId} のように書く。 */
export function buildContext(state: RunState, data: GameData): Record<string, string> {
  const { setup } = state
  const history = data.world.histories.find((h) => h.id === setup.picks['history'])
  const alien = data.world.aliens.find((a) => a.id === setup.picks['alien'])
  const here = state.poi === null ? '宇宙' : (data.areas[state.area]?.name ?? '')
  const ctx: Record<string, string> = {
    name: state.playerName,
    companion: setup.companionName,
    ship: setup.shipName,
    here,
    'a:name': alien?.name ?? '',
  }
  Object.entries(setup.picks).forEach(([key, value]) => {
    ctx[`pick:${key}`] = pickName(data, setup.story, key, value)
  })
  Object.entries(setup.beats).forEach(([beat, placement]) => {
    const poi = setup.sector.pois.find((p) => p.id === placement.poi)
    ctx[`place:${beat}`] = poi?.name ?? ''
    const area = poi?.area ? data.areas[poi.area] : undefined
    ctx[`site:${beat}`] = placement.slot && area ? area.slots[placement.slot].name : (poi?.name ?? '')
  })
  Object.entries(history?.vars ?? {}).forEach(([k, v]) => {
    ctx[`v:${k}`] = v
  })
  Object.entries(state.counters).forEach(([k, v]) => {
    ctx[`counter:${k}`] = String(v)
  })
  // 物語の言葉（{kin} など）は、ほかの差し込み語を埋めてから足す
  const base = { ...ctx }
  Object.entries(data.stories[setup.story]?.words ?? {}).forEach(([word, variants]) => {
    ctx[word] = fill(pickVariant(variants, state) ?? '', base)
  })
  return ctx
}

/** 条件に合う最初の言い回し */
export function pickVariant(variants: readonly Variant[], state: RunState): string | null {
  return variants.find((v) => check(v.when, state))?.t ?? null
}

export const PLACEHOLDER = /\{([a-z]+(?::[a-zA-Z0-9_]+)?)\}/g

export function fill(template: string, ctx: Readonly<Record<string, string>>): string {
  return template.replace(PLACEHOLDER, (whole, key: string) => ctx[key] ?? (key.startsWith('counter:') ? '0' : whole))
}

/** 今の章の目的（差し込み語を埋めたもの） */
export function currentGoal(state: RunState, data: GameData): string {
  const goal = data.stories[state.setup.story]?.chapters.find((c) => c.id === state.chapter)?.goal
  if (goal === undefined) return ''
  const text = typeof goal === 'string' ? goal : pickVariant(goal, state)
  return text === null ? '' : fill(text, buildContext(state, data))
}

/** 画面に出す1ページ分の文章 */
export interface Page {
  readonly who: string | null
  readonly text: string
}

/** 条件を満たすページだけを、差し込み語を埋めて返す */
export function renderPages(segments: readonly Segment[], state: RunState, data: GameData): Page[] {
  const ctx = buildContext(state, data)
  return segments
    .filter((s) => check(s.when, state))
    .map((s) => ({ who: s.who === undefined ? null : fill(s.who, ctx), text: fill(s.t, ctx) }))
}

export { resolveId } from './ids'

/** 1ページに出せる文字数（全角で数える。改行は数えない） */
export const PAGE_LIMIT = 50

export function pageLength(text: string): number {
  return [...text.replace(/\n/g, '')].length
}
