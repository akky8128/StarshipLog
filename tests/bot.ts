import type { Choice, GameData } from '../src/data/schema'
import { reduce } from '../src/engine/game'
import { tileAt, visibleObjects, type PlacedObject } from '../src/engine/map'
import { createRng, type Rng } from '../src/engine/rng'
import { currentScene } from '../src/engine/scene'
import { distance } from '../src/engine/sector'
import { blocks, isClosed } from '../src/engine/closures'
import { fuelPrice, shopProducts } from '../src/engine/shop'
import { goalPois, nearbyPoi, visiblePois } from '../src/engine/space'
import type { Action, Dir, FlyInput, Poi, RunState } from '../src/engine/state'
import { buildContext, currentGoal, fill, renderPages } from '../src/engine/text'

/** 自動で1周を遊ぶテスト用のプレイヤー。行き止まり・死にすぎ・1周の長さを調べる。 */
export interface BotStats {
  readonly pages: number
  readonly choices: number
  readonly steps: number
  readonly flightSec: number
  /** 1周の間で最も減ったときの値（資源のきつさを測る） */
  readonly low: Readonly<{ hp: number; oxygen: number; fuel: number; money: number }>
  /** 漂流した回数 */
  readonly adrift: number
  /** 画面に出た文のうち、差し込み語が埋まらずに残ったもの */
  readonly unfilled: readonly string[]
}

const LEFTOVER = /\{[a-z]+(?::[a-zA-Z0-9_]+)?\}/

/** 今、画面に出ている文（場面の文・選択肢・目的）のうち、差し込み語が残っているもの */
function leftovers(state: RunState, data: GameData): string[] {
  const scene = currentScene(state, data)
  const texts = [
    currentGoal(state, data),
    ...(scene?.pages.flatMap((p) => [p.text, p.who ?? '']) ?? []),
    ...(scene?.choices.map((c) => c.label) ?? []),
  ]
  return texts.filter((t) => LEFTOVER.test(t))
}

/** 結末で出る文（結末の本文・人物の名前と後日談・記録） */
function endingTexts(state: RunState, data: GameData): string[] {
  if (state.mode.kind !== 'ending') return []
  const ending = data.endings[state.mode.ending]
  const ctx = buildContext(state, data)
  const cast = (data.stories[state.setup.story]?.cast ?? []).filter((c) => state.met.includes(c.id))
  return [
    ...(ending ? renderPages(ending.text, state, data).map((p) => p.text) : []),
    ...cast.flatMap((c) => [fill(c.name, ctx), fill(c.role, ctx), renderPages(c.epilogue, state, data)[0]?.text ?? '']),
    ...state.log.flatMap((l) => [l.text, l.choice ?? '', l.quote ?? '']),
  ]
}

export interface BotResult {
  readonly state: RunState
  readonly stats: BotStats
  /** 先へ進めなくなった理由（null なら結末まで遊べた） */
  readonly stuck: string | null
  /** 通った章の順番 */
  readonly path: readonly string[]
}

const DT = 0.1
const MAX_ACTIONS = 60000
const LEG_LIMIT_SEC = 240

/** 画面で読む・選ぶ・歩く・飛ぶのにかかるおおよその秒数から、1周の分数を見積もる */
export function estimateMinutes(s: BotStats): number {
  return (s.pages * 4.5 + s.choices * 3 + s.steps * 0.35 + s.flightSec * 1.2) / 60
}

const DIRS: readonly [Dir, number, number][] = [
  ['up', 0, -1],
  ['down', 0, 1],
  ['left', -1, 0],
  ['right', 1, 0],
]

/** 目的の物の隣まで歩く道（最後の一歩でぶつかる）。危険な地形はなるべく避ける。 */
function pathTo(state: RunState, data: GameData, target: PlacedObject): Dir[] | null {
  return search(state, data, target, true) ?? search(state, data, target, false)
}

function search(state: RunState, data: GameData, target: PlacedObject, avoidHazard: boolean): Dir[] | null {
  const area = data.areas[state.area]
  if (!area) return null
  const blocked = new Set(visibleObjects(state, data).map((o) => `${o.x},${o.y}`))
  const start = `${state.x},${state.y}`
  const prev = new Map<string, [string, Dir] | null>([[start, null]])
  const queue: [number, number][] = [[state.x, state.y]]
  while (queue.length > 0) {
    const [x, y] = queue.shift() as [number, number]
    for (const [dir, dx, dy] of DIRS) {
      const nx = x + dx
      const ny = y + dy
      if (nx === target.x && ny === target.y) {
        const path: Dir[] = [dir]
        let k: string = `${x},${y}`
        while (prev.get(k)) {
          const [pk, pd] = prev.get(k) as [string, Dir]
          path.unshift(pd)
          k = pk
        }
        return path
      }
      const key = `${nx},${ny}`
      const tile = tileAt(area, nx, ny)
      if (!tile?.walkable || blocked.has(key) || prev.has(key)) continue
      if (avoidHazard && tile.hazard) continue
      prev.set(key, [`${x},${y}`, dir])
      queue.push([nx, ny])
    }
  }
  return null
}

function endsInDeath(choice: Choice, data: GameData): boolean {
  const deaths = new Set([...Object.values(data.world.deathEndings), 'death_adrift'])
  return (choice.effects ?? []).some((e) => 'ending' in e && deaths.has(e.ending))
}

interface Mind {
  readonly rng: Rng
  readonly visits: Map<string, number>
  talkedChapter: string
  wantTalk: boolean
}

function chooseInScene(state: RunState, data: GameData, mind: Mind): Action | null {
  const view = currentScene(state, data)
  const scene = state.mode.kind === 'scene' ? data.scenes[state.mode.scene] : undefined
  if (!view || !scene) return null
  const open = view.choices.filter((c) => !c.locked)
  if (open.length === 0) return null
  const choiceOf = (index: number): Choice => scene.choices[index] as Choice
  const story = data.stories[state.setup.story]
  if (scene.id === story?.shipScene) {
    const has = (pred: (c: Choice) => boolean) => open.find((c) => pred(choiceOf(c.index)))
    const talk = has((c) => (c.effects ?? []).some((e) => 'event' in e))
    // 話したい時は、話す選択があれば話す。仲間が去って話せなければ諦める（開け閉めを繰り返さない）
    if (mind.wantTalk) {
      mind.wantTalk = false
      if (talk) return { type: 'choose', index: talk.index }
    }
    const launch = has((c) => (c.effects ?? []).some((e) => 'launch' in e))
    if (launch && state.poi !== null) return { type: 'choose', index: launch.index }
    const close = has((c) => !c.effects && !c.next) ?? open[open.length - 1]
    return close ? { type: 'choose', index: close.index } : null
  }
  const visits = (mind.visits.get(scene.id) ?? 0) + 1
  mind.visits.set(scene.id, visits)
  const safe = open.filter((c) => !endsInDeath(choiceOf(c.index), data))
  const pool = safe.length > 0 ? safe : open
  // 同じ場面を何度も繰り返すなら、物語が進む選択肢を優先する
  const progressing = pool.filter((c) =>
    (choiceOf(c.index).effects ?? []).some((e) => 'chapter' in e || 'done' in e || 'ending' in e),
  )
  const candidates = visits > 3 && progressing.length > 0 ? progressing : pool
  const picked = candidates[mind.rng.int(0, candidates.length - 1)]
  return picked ? { type: 'choose', index: picked.index } : null
}

function needsSupplies(state: RunState): boolean {
  const s = state.stats
  return s.fuel < s.maxFuel * 0.7 || s.oxygen < s.maxOxygen * 0.7 || s.hp < s.maxHp * 0.5
}

function shopAction(state: RunState, data: GameData): Action {
  const s = state.stats
  const products = shopProducts(state, data).filter((p) => p.canBuy)
  const want = (id: string) => products.find((p) => p.id === id)
  const order: (string | null)[] = [
    s.fuel < s.maxFuel * 0.7 ? 'fuel' : null,
    s.oxygen < s.maxOxygen * 0.7 ? 'oxygen' : null,
    s.hp < s.maxHp * 0.5 ? 'medpack' : null,
  ]
  const pick = order.map((id) => (id ? want(id) : undefined)).find((p) => p !== undefined)
  return pick ? { type: 'buy', product: pick.id } : { type: 'close' }
}

function useSupplies(state: RunState): Action | null {
  const s = state.stats
  if (s.oxygen < 12 && state.items['oxygen_tank']) return { type: 'use', item: 'oxygen_tank' }
  if (s.hp < 35 && state.items['medpack']) return { type: 'use', item: 'medpack' }
  if (s.fuel < 10 && state.items['fuel_cell']) return { type: 'use', item: 'fuel_cell' }
  return null
}

function exploreAction(state: RunState, data: GameData): Action | string {
  const objects = visibleObjects(state, data)
  const sites = objects.filter((o) => o.kind === 'site')
  // 封鎖で閉まった店には向かわない（ぶつかっても開かないので）
  const shopOpen = state.poi !== null && !blocks(state, data, state.poi, 'shop')
  const shop = shopOpen ? objects.find((o) => o.kind === 'shop') : undefined
  const ship = objects.find((o) => o.kind === 'ship')
  const canAfford = state.stats.money >= 20
  const targets = [...sites, ...(shop && needsSupplies(state) && canAfford && !state.flags['bot:shopped'] ? [shop] : []), ...(ship ? [ship] : [])]
  for (const target of targets) {
    const path = pathTo(state, data, target)
    if (path && path[0]) return { type: 'move', dir: path[0] }
  }
  return `地上で行き先がない（${state.area}）`
}

/** 目的地へ向かう簡単な自動操縦。目標速度との差を打ち消す向きに噴射する。 */
function autopilot(state: RunState, target: Poi, data: GameData): FlyInput {
  const f = data.world.flight
  const dx = target.x - state.ship.x
  const dy = target.y - state.ship.y
  const dist = Math.hypot(dx, dy)
  const brake = f.accel * 0.6
  const desired = Math.min(f.maxSpeed * 0.9, Math.sqrt(2 * brake * Math.max(0, dist - target.r)) * 0.7 + 8)
  const wantVx = (dx / dist) * desired - state.ship.vx
  const wantVy = (dy / dist) * desired - state.ship.vy
  if (Math.hypot(wantVx, wantVy) < 6) return { thrust: 0, turn: 0 }
  const want = Math.atan2(wantVy, wantVx)
  let diff = want - state.ship.angle
  diff = Math.atan2(Math.sin(diff), Math.cos(diff))
  const turn: -1 | 0 | 1 = Math.abs(diff) < 0.08 ? 0 : diff > 0 ? 1 : -1
  return { thrust: Math.abs(diff) < 0.3 ? 1 : 0, turn }
}

function spaceTarget(state: RunState, data: GameData): Poi | null {
  // 封鎖で降りられない場所は、行き先にしない
  const pois = visiblePois(state, data).filter((p) => p.kind === 'signal' || !blocks(state, data, p.id, 'land'))
  const goals = goalPois(state, data)
  const near = (list: Poi[]) => list.sort((a, b) => distance(a, state.ship) - distance(b, state.ship))[0] ?? null
  const stations = pois.filter((p) => p.area && data.areas[p.area]?.shop?.includes('fuel') && !isClosed(state, data, p))
  // 燃料を買える値段のお金がある時だけ、買いに寄る（買えないのに降り続けないように）
  if (state.stats.fuel < state.stats.maxFuel * 0.35 && state.stats.money >= fuelPrice(state) && stations.length > 0) return near(stations)
  const goal = near(pois.filter((p) => goals.has(p.id)))
  if (goal) return goal
  // 目的地が見えなければ、信号を調べて回る
  return near(pois.filter((p) => p.kind === 'signal')) ?? near(stations)
}

function sceneId(state: RunState): string | null {
  return state.mode.kind === 'scene' ? state.mode.scene : null
}

function canBuyFuelAt(poi: Poi, state: RunState, data: GameData): boolean {
  const sells = poi.area && !isClosed(state, data, poi) ? (data.areas[poi.area]?.shop?.includes('fuel') ?? false) : false
  return sells && state.stats.money >= fuelPrice(state)
}

function spaceAction(state: RunState, data: GameData, mind: Mind, leg: { sec: number }): Action | string {
  if (mind.wantTalk) return { type: 'shipMenu' }
  const near = nearbyPoi(state, data)
  // 燃料が尽きたら、人と同じように、そばの信号か燃料を買える場所に寄る
  if (state.stats.fuel <= 0 && near && (near.kind === 'signal' || canBuyFuelAt(near, state, data))) {
    leg.sec = 0
    return { type: 'approach' }
  }
  const target = spaceTarget(state, data)
  if (!target) return '宇宙で行き先がない'
  if (near && near.id === target.id) {
    leg.sec = 0
    return { type: 'approach' }
  }
  leg.sec += DT
  if (leg.sec > LEG_LIMIT_SEC) return `宇宙で ${target.name} にたどり着けない`
  return { type: 'fly', input: autopilot(state, target, data), dt: DT }
}

function nextAction(state: RunState, data: GameData, mind: Mind, leg: { sec: number }): Action | string {
  const supply = state.mode.kind === 'explore' || state.mode.kind === 'space' ? useSupplies(state) : null
  if (supply) return supply
  switch (state.mode.kind) {
    case 'scene':
      return chooseInScene(state, data, mind) ?? `場面 ${state.mode.scene} で選べる選択肢がない`
    case 'shop':
      return shopAction(state, data)
    case 'explore':
      return exploreAction(state, data)
    default:
      return spaceAction(state, data, mind, leg)
  }
}

/** 1周を自動で遊ぶ */
export function autoplay(data: GameData, initial: RunState, seed: number): BotResult {
  const mind: Mind = { rng: createRng(seed), visits: new Map(), talkedChapter: '', wantTalk: false }
  const leg = { sec: 0 }
  let state = initial
  let pages = currentScene(state, data)?.pages.length ?? 0
  let choices = 0
  let steps = 0
  let flightSec = 0
  let adrift = 0
  let low = { hp: state.stats.hp, oxygen: state.stats.oxygen, fuel: state.stats.fuel, money: state.stats.money }
  const path: string[] = [state.chapter]
  const unfilled = new Set<string>(leftovers(state, data))
  const result = (stuck: string | null): BotResult => ({
    state,
    stats: { pages, choices, steps, flightSec, low, adrift, unfilled: [...unfilled] },
    stuck,
    path,
  })
  for (let i = 0; i < MAX_ACTIONS; i++) {
    if (state.mode.kind === 'ending') {
      const texts = endingTexts(state, data)
      texts.filter((t) => LEFTOVER.test(t)).forEach((t) => unfilled.add(t))
      // 結末の本文と、回想（記録・人物を1枚ずつ）も読む時間に入れる
      const met = (data.stories[state.setup.story]?.cast ?? []).filter((c) => state.met.includes(c.id)).length
      pages += texts.length > 0 ? (data.endings[state.mode.ending]?.text.length ?? 0) + state.log.length + met : 0
      return result(null)
    }
    if (state.chapter !== mind.talkedChapter) {
      mind.talkedChapter = state.chapter
      mind.wantTalk = true
    }
    const action = nextAction(state, data, mind, leg)
    if (typeof action === 'string') return result(action)
    if (action.type === 'choose') choices++
    if (action.type === 'fly') flightSec += DT
    let next = reduce(state, action, data)
    if (action.type === 'move' && next.steps > state.steps) steps++
    if (action.type === 'close') next = { ...next, flags: { ...next.flags, 'bot:shopped': true } }
    // 別の場所に降りたら、また買い物できるようにする
    if (next.poi !== state.poi) next = { ...next, flags: { ...next.flags, 'bot:shopped': false } }
    const entered = sceneId(next)
    if (entered !== null && entered !== sceneId(state)) pages += currentScene(next, data)?.pages.length ?? 0
    if ((entered !== null && entered !== sceneId(state)) || next.chapter !== state.chapter) {
      leftovers(next, data).forEach((t) => unfilled.add(t))
    }
    if (next.chapter !== state.chapter) path.push(next.chapter)
    const adriftScene = data.stories[state.setup.story]?.adriftScene ?? data.world.adriftScene
    if (entered === adriftScene && entered !== sceneId(state)) adrift++
    const st = next.stats
    low = { hp: Math.min(low.hp, st.hp), oxygen: Math.min(low.oxygen, st.oxygen), fuel: Math.min(low.fuel, st.fuel), money: Math.min(low.money, st.money) }
    state = next
  }
  return result('手数の上限に達した')
}
