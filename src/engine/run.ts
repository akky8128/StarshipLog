import type { GameData, Outfit } from '../data/schema'
import type { Scenario } from '../data/schemaStory'
import type { Job } from '../data/schemaWorld'
import { areaFor } from './area'
import { pickOptions } from './picks'
import { createRng, deriveSeed, pick, shuffle, type Rng } from './rng'
import { createRoute } from './route'
import { enterScene } from './scene'
import type { RunSetup, RunState, Stats } from './state'

export const MAX_NAME_LENGTH = 8
/** 職業に合わせて示すシナリオの数 */
export const OFFER_COUNT = 3

/** 名前から制御文字と前後の空白を取り除き、最大文字数で切る */
export function sanitizeName(raw: string): string {
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim()
  return [...cleaned].slice(0, MAX_NAME_LENGTH).join('')
}

export function randomName(data: GameData, rng: Rng): string {
  return pick(rng, data.world.playerNames)
}

/** 周のシードで、主人公の職業を決める */
export function rollJob(seed: number, data: GameData): Job {
  return pick(createRng(deriveSeed(seed, 0x10b)), data.world.jobs)
}

/**
 * 職業に合ったシナリオを3つ示す。合うものが足りなければ、ほかのシナリオで埋める。
 * 直前の周のシナリオは、なるべく後ろに回す。
 */
export function offerScenarios(seed: number, data: GameData, jobId: string, last: string | null = null): Scenario[] {
  const rng = createRng(deriveSeed(seed, 0x0ffe))
  const all = Object.values(data.scenarios).sort((a, b) => a.id.localeCompare(b.id))
  const fresh = (list: readonly Scenario[]) => [...list.filter((s) => s.id !== last), ...list.filter((s) => s.id === last)]
  const matching = fresh(shuffle(rng, all.filter((s) => s.jobs.includes(jobId))))
  const others = fresh(shuffle(rng, all.filter((s) => !s.jobs.includes(jobId))))
  return [...matching, ...others].slice(0, OFFER_COUNT)
}

export function createSetup(seed: number, data: GameData, scenario: Scenario, job: Job): Omit<RunSetup, 'outfit'> {
  const rng = createRng(seed)
  const options = pickOptions(data, scenario.id)
  const picks: Record<string, string> = {}
  Object.keys(options)
    .sort()
    .forEach((key) => {
      picks[key] = pick(rng, options[key] ?? []).id
    })
  return {
    job: job.id,
    scenario: scenario.id,
    picks,
    shipName: pick(rng, data.world.shipNames),
    route: createRoute(rng, scenario, data),
    fuelPrice: data.world.products.fuel.price,
  }
}

function startStats(scenario: Scenario, job: Job): Stats {
  const s = scenario.start.stats
  const fuel = Math.min(s.maxFuel, s.fuel + (job.bonus?.fuel ?? 0))
  return { hp: s.hp, maxHp: s.hp, oxygen: s.oxygen, maxOxygen: s.maxOxygen, fuel, maxFuel: s.maxFuel, money: s.money + (job.bonus?.money ?? 0) }
}

function startItems(scenario: Scenario, job: Job): Record<string, number> {
  const items: Record<string, number> = { ...(scenario.start.items ?? {}) }
  Object.entries(job.bonus?.items ?? {}).forEach(([id, n]) => {
    items[id] = (items[id] ?? 0) + n
  })
  return items
}

export function createRun(playerName: string, seed: number, data: GameData, scenarioId: string, jobId: string, outfit: Outfit = 'suit'): RunState {
  const name = sanitizeName(playerName)
  if (name.length === 0) throw new Error('名前が入力されていません')
  const scenario = data.scenarios[scenarioId]
  const job = data.world.jobs.find((j) => j.id === jobId)
  if (!scenario || !job) throw new Error(`シナリオか職業がありません: ${scenarioId} / ${jobId}`)
  const setup = { ...createSetup(seed, data, scenario, job), outfit }
  const first = setup.route.nodes[0]
  const place = first ? data.places[first.place] : undefined
  const system = first ? data.systems[first.system] : undefined
  if (!first || !place || !system) throw new Error(`出発地のデータがありません: ${scenarioId}`)
  const area = areaFor(seed, place)
  const run: RunState = {
    version: 4,
    seed,
    nonce: 0,
    playerName: name,
    setup,
    chapter: scenario.chapters[0]?.id ?? '',
    node: first.id,
    landed: true,
    arriving: false,
    x: area.start.x,
    y: area.start.y,
    stats: startStats(scenario, job),
    items: startItems(scenario, job),
    flags: {},
    counters: {},
    clock: { ship: 0, home: 0 },
    notes: [...new Set([...data.world.startNotes, ...(scenario.start.notes ?? []), system.note.id])],
    resolved: {},
    visited: [first.id],
    met: [],
    left: [],
    seen: [],
    log: [],
    mode: { kind: 'scene', scene: scenario.start.scene },
    steps: 0,
    message: null,
  }
  // 始まりの場面にも「入った時の効果」を起こす
  return enterScene(null, run, data)
}
