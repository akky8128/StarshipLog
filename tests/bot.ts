import type { GameData } from '../src/data/schema'
import { flattenEffects } from '../src/data/schema'
import { currentArea } from '../src/engine/area'
import { reduce } from '../src/engine/game'
import { visibleObjects, type PlacedObject } from '../src/engine/map'
import { walkPath } from '../src/engine/path'
import { castOfRun } from '../src/engine/recall'
import { createRng, type Rng } from '../src/engine/rng'
import { currentScene } from '../src/engine/scene'
import { shopProducts } from '../src/engine/shop'
import { buildContext, currentGoal, fill, renderPages } from '../src/engine/text'
import { leaveBlock, travelOptions } from '../src/engine/travel'
import type { Action, RunState } from '../src/engine/state'

// テスト用の自動プレイヤー。人がしそうな遊び方で1周を最後まで遊び、行き止まりや長さを調べる。

export interface BotStats {
  readonly pages: number
  readonly choices: number
  readonly steps: number
  readonly travels: number
  readonly shops: number
  /** 回り道（燃料切れ・大けが）の回数 */
  readonly mishaps: number
  /** 1周の間で最も減ったときの値 */
  readonly low: Readonly<{ hp: number; oxygen: number; fuel: number; money: number }>
  /** 画面に出た文のうち、差し込み語が埋まらずに残ったもの */
  readonly unfilled: readonly string[]
}

export interface BotResult {
  readonly state: RunState
  readonly stats: BotStats
  /** 先へ進めなくなった理由（null なら結末まで遊べた） */
  readonly stuck: string | null
  /** 通った章の順番 */
  readonly path: readonly string[]
}

const MAX_ACTIONS = 20000
const LEFTOVER = /\{[a-z]+(?::[a-zA-Z0-9_]+)?\}/

/** 画面で読む・選ぶ・歩く・航路を選ぶのにかかるおおよその秒数から、1周の分数を見積もる */
export function estimateMinutes(s: BotStats): number {
  return (s.pages * 4.5 + s.choices * 3 + s.steps * 0.35 + s.travels * 10 + s.shops * 8) / 60
}

interface Mind {
  readonly rng: Rng
  /** 選んだ選択肢の回数（場面#番号） */
  readonly used: Map<string, number>
  /** 話しかけた人や寄った店（寄港地#物） */
  readonly talked: Set<string>
  stats: BotStats
  path: string[]
}

function screenTexts(state: RunState, data: GameData): string[] {
  const scene = currentScene(state, data)
  return [currentGoal(state, data), ...(scene?.pages.flatMap((p) => [p.text, p.who ?? '']) ?? []), ...(scene?.choices.map((c) => c.label) ?? [])]
}

function endingTexts(state: RunState, data: GameData): string[] {
  if (state.mode.kind !== 'ending') return []
  const ending = data.endings[state.mode.ending]
  const ctx = buildContext(state, data)
  const cast = castOfRun(state, data).filter((c) => state.met.includes(c.id))
  return [
    ...(ending ? renderPages(ending.text, state, data).map((p) => p.text) : []),
    ...cast.flatMap((c) => [fill(c.name, ctx), fill(c.role, ctx), renderPages(c.epilogue, state, data)[0]?.text ?? '']),
    ...state.log.flatMap((l) => [l.text, l.choice ?? '', l.quote ?? '']),
  ]
}

function launchIndex(state: RunState, data: GameData): number | null {
  const scene = state.mode.kind === 'scene' ? data.scenes[state.mode.scene] : undefined
  const view = currentScene(state, data)
  const found = view?.choices.find((c) => !c.locked && flattenEffects(scene?.choices[c.index]?.effects).some((e) => 'launch' in e))
  return found?.index ?? null
}

/** 場面の選択肢を選ぶ。まだ選んでいない選択肢を優先し、同じなら運で。船内では、出航したい時は出航する。 */
function chooseInScene(state: RunState, data: GameData, mind: Mind, wantLaunch: boolean): Action {
  const view = currentScene(state, data)
  const open = (view?.choices ?? []).filter((c) => !c.locked)
  const ship = data.scenarios[state.setup.scenario]?.shipScene
  if (state.mode.kind === 'scene' && state.mode.scene === ship && wantLaunch) {
    const launch = launchIndex(state, data)
    if (launch !== null) return { type: 'choose', index: launch }
  }
  const id = view?.id ?? ''
  const score = (index: number) => (mind.used.get(`${id}#${index}`) ?? 0) + mind.rng.next() * 0.9
  const best = open.reduce<{ index: number; s: number } | null>((top, c) => {
    const s = score(c.index)
    return top === null || s < top.s ? { index: c.index, s } : top
  }, null)
  const index = best?.index ?? 0
  mind.used.set(`${id}#${index}`, (mind.used.get(`${id}#${index}`) ?? 0) + 1)
  return { type: 'choose', index }
}

function chooseRoute(state: RunState, data: GameData, mind: Mind): Action {
  if (leaveBlock(state, data) !== null) return { type: 'land' }
  const options = travelOptions(state, data).filter((o) => o.blocked === null)
  const option = options[mind.rng.int(0, Math.max(0, options.length - 1))]
  if (!option) return { type: 'land' }
  const through = option.hazard !== null && (!option.canDetour || (state.stats.hp > option.throughHp + 40 && mind.rng.next() < 0.5))
  return { type: 'travel', to: option.node.id, through }
}

function shopAction(state: RunState, data: GameData): Action {
  const products = shopProducts(state, data)
  const fuel = products.find((p) => p.id === 'fuel' && p.canBuy)
  if (fuel && state.stats.fuel + data.world.products.fuel.amount <= state.stats.maxFuel + 5) return { type: 'buy', product: 'fuel' }
  const med = products.find((p) => p.id === 'medpack' && p.canBuy)
  if (med && state.stats.hp < state.stats.maxHp * 0.5 && state.stats.money > med.price + 40) return { type: 'buy', product: 'medpack' }
  return { type: 'close' }
}

/** 地上で次に向かう物。物語とイベントの場所、補給、人、最後に船。 */
function nextTarget(state: RunState, data: GameData, mind: Mind): PlacedObject | null {
  const objects = visibleObjects(state, data)
  const site = objects.find((o) => o.kind === 'site')
  if (site) return site
  const shop = objects.find((o) => o.kind === 'shop')
  const needsFuel = state.stats.fuel < state.stats.maxFuel - data.world.products.fuel.amount && state.stats.money >= state.setup.fuelPrice
  if (shop && needsFuel && !mind.talked.has(`${state.node}#shop`)) return shop
  const person = objects.find((o) => (o.kind === 'npc' || o.kind === 'thing') && !mind.talked.has(`${state.node}#${o.id}`))
  if (person && mind.rng.next() < 0.6) return person
  return objects.find((o) => o.kind === 'ship') ?? null
}

/** 地上で1つの物まで歩いてぶつかる */
function walkTo(state: RunState, data: GameData, target: PlacedObject, mind: Mind): RunState | null {
  const path = walkPath(state, data, target)
  if (!path) return null
  mind.talked.add(`${state.node}#${target.kind === 'shop' ? 'shop' : target.id}`)
  let s = state
  for (const dir of path) {
    s = reduce(s, { type: 'move', dir }, data)
    mind.stats = { ...mind.stats, steps: mind.stats.steps + 1 }
    if (s.mode.kind !== 'explore') break
  }
  return s
}

function track(state: RunState, mind: Mind, data: GameData, before: RunState): void {
  const { stats } = mind
  const low = {
    hp: Math.min(stats.low.hp, state.stats.hp),
    oxygen: Math.min(stats.low.oxygen, state.stats.oxygen),
    fuel: Math.min(stats.low.fuel, state.stats.fuel),
    money: Math.min(stats.low.money, state.stats.money),
  }
  const enteredScene = state.mode.kind === 'scene' && (before.mode.kind !== 'scene' || before.mode.scene !== state.mode.scene)
  const pages = enteredScene ? (currentScene(state, data)?.pages.length ?? 0) : 0
  const shown = enteredScene || state.mode.kind === 'ending' ? [...screenTexts(state, data), ...endingTexts(state, data)] : []
  const mishaps = Math.max(0, (state.counters['mishap'] ?? 0) - (before.counters['mishap'] ?? 0))
  mind.stats = { ...stats, low, pages: stats.pages + pages, unfilled: [...stats.unfilled, ...shown.filter((t) => LEFTOVER.test(t))], mishaps: stats.mishaps + mishaps }
  if (mind.path[mind.path.length - 1] !== state.chapter) mind.path.push(state.chapter)
}

function step(state: RunState, data: GameData, mind: Mind): RunState | null {
  switch (state.mode.kind) {
    case 'scene': {
      const wantLaunch = visibleObjects(state, data).every((o) => o.kind !== 'site') || leaveBlock(state, data) === null
      mind.stats = { ...mind.stats, choices: mind.stats.choices + 1 }
      return reduce(state, chooseInScene(state, data, mind, wantLaunch), data)
    }
    case 'shop':
      mind.stats = { ...mind.stats, shops: mind.stats.shops + 1 }
      return reduce(state, shopAction(state, data), data)
    case 'route': {
      const action = chooseRoute(state, data, mind)
      if (action.type === 'travel') mind.stats = { ...mind.stats, travels: mind.stats.travels + 1 }
      return reduce(state, action, data)
    }
    case 'explore': {
      if (!currentArea(state, data)) return null
      const target = nextTarget(state, data, mind)
      return target ? walkTo(state, data, target, mind) : null
    }
    case 'ending':
      return state
  }
}

export function autoplay(data: GameData, initial: RunState, seed: number): BotResult {
  const mind: Mind = {
    rng: createRng(seed ^ 0x5eed),
    used: new Map(),
    talked: new Set(),
    stats: { pages: 0, choices: 0, steps: 0, travels: 0, shops: 0, mishaps: 0, low: { ...initial.stats }, unfilled: [] },
    path: [initial.chapter],
  }
  let state = initial
  track(state, mind, data, { ...initial, mode: { kind: 'explore' } })
  for (let i = 0; i < MAX_ACTIONS; i++) {
    if (state.mode.kind === 'ending') return { state, stats: mind.stats, stuck: null, path: mind.path }
    const next = step(state, data, mind)
    if (next === null) return { state, stats: mind.stats, stuck: `${state.mode.kind} で進めない（${state.node}）`, path: mind.path }
    track(next, mind, data, state)
    state = next
  }
  return { state, stats: mind.stats, stuck: `${MAX_ACTIONS}手で終わらない（${state.mode.kind} ${state.node}）`, path: mind.path }
}
