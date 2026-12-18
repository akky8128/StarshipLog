import type { GameData, Segment, Variant } from '../data/schema'
import { formatDays, yearsOf } from './clock'
import { check } from './conditions'
import { pickName } from './picks'
import type { RunState } from './state'

/** 固定の寄港地の場所と星系の名前（{stop:goal}・{sys:goal}） */
function stopWords(state: RunState, data: GameData): Record<string, string> {
  const words: Record<string, string> = {}
  state.setup.route.nodes.forEach((n) => {
    if (n.stop === null) return
    words[`stop:${n.stop}`] = data.places[n.place]?.name ?? ''
    words[`sys:${n.stop}`] = data.systems[n.system]?.name ?? ''
  })
  return words
}

/** 文章中で使える差し込み語。{name} や {stop:goal} のように書く。 */
export function buildContext(state: RunState, data: GameData): Record<string, string> {
  const { setup } = state
  const node = setup.route.nodes.find((n) => n.id === state.node)
  const ctx: Record<string, string> = {
    name: state.playerName,
    ship: setup.shipName,
    here: node ? (data.places[node.place]?.name ?? '') : '',
    system: node ? (data.systems[node.system]?.name ?? '') : '',
    job: data.world.jobs.find((j) => j.id === setup.job)?.name ?? '',
    shiptime: formatDays(state.clock.ship),
    hometime: formatDays(state.clock.home),
    shipyears: String(yearsOf(state.clock.ship)),
    homeyears: String(yearsOf(state.clock.home)),
    ...stopWords(state, data),
  }
  Object.entries(setup.picks).forEach(([key, value]) => {
    ctx[`pick:${key}`] = pickName(data, setup.scenario, key, value)
  })
  Object.entries(state.counters).forEach(([k, v]) => {
    ctx[`counter:${k}`] = String(v)
  })
  // シナリオの言葉（{kin} など）は、ほかの差し込み語を埋めてから足す
  const base = { ...ctx }
  Object.entries(data.scenarios[setup.scenario]?.words ?? {}).forEach(([word, variants]) => {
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
  const goal = data.scenarios[state.setup.scenario]?.chapters.find((c) => c.id === state.chapter)?.goal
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
