import { pickOptions } from '../engine/picks'
import { MAX_NAME_LENGTH } from '../engine/run'
import type { GameData } from './gameData'
import type { Cast, Condition, Effect, Segment, Variant } from './schema'
import type { GameEvent, Scenario } from './schemaStory'
import { checkPage, placeholderSizes, type PlaceholderSizes } from './validateText'

/** 選択肢・記録の文字数の上限 */
export const LABEL_LIMIT = 30

/** 場面の持ち主（シナリオかイベント）。共通の場面なら null。 */
export type Owner = { readonly kind: 'scenario'; readonly def: Scenario } | { readonly kind: 'event'; readonly def: GameEvent }

/** 検査の文脈 */
export interface Ctx {
  readonly data: GameData
  readonly owner: Owner | null
  readonly sizes: PlaceholderSizes
  readonly out: string[]
}

export function ctxFor(data: GameData, owner: Owner | null, out: string[]): Ctx {
  return { data, owner, sizes: placeholderSizes(data, owner?.kind === 'scenario' ? owner.def : null, MAX_NAME_LENGTH), out }
}

/** 場面の持ち主（シナリオかイベント。場面のIDは持ち主のID_で始まる） */
export function ownerOf(sceneId: string, data: GameData): Owner | null {
  const scenario = Object.values(data.scenarios).find((s) => sceneId.startsWith(`${s.id}_`))
  if (scenario) return { kind: 'scenario', def: scenario }
  const event = Object.values(data.events).find((e) => sceneId.startsWith(`${e.id}_`))
  return event ? { kind: 'event', def: event } : null
}

const scenarioOf = (c: Ctx): Scenario | null => (c.owner?.kind === 'scenario' ? c.owner.def : null)

/** {identity} などを、ありうる全ての値に展開する（シナリオの抽選だけ） */
export function expandId(id: string, data: GameData, owner: Owner | null): string[] {
  const options = owner?.kind === 'scenario' ? pickOptions(data, owner.def.id) : {}
  return [...id.matchAll(/\{([a-z]+)\}/g)].reduce<string[]>((ids, m) => {
    const key = m[1] as string
    const values = (options[key] ?? []).map((o) => o.id)
    return ids.flatMap((i) => (values.length === 0 ? [i] : values.map((v) => i.split(`{${key}}`).join(v))))
  }, [id])
}

function checkIds(raw: string, exists: (id: string) => boolean, c: Ctx, message: string): void {
  expandId(raw, c.data, c.owner).forEach((id) => {
    if (!exists(id)) c.out.push(`${message} ${id}`)
  })
}

export function checkSceneRef(id: string, c: Ctx, where: string): void {
  checkIds(id, (s) => Boolean(c.data.scenes[s]), c, `${where}: 存在しない場面`)
}

/** カウンターのID。{counter:x} で文に出せる字だけ */
const COUNTER_ID = /^[A-Za-z0-9_{}]+$/

function checkCounterId(id: string, c: Ctx, where: string): void {
  if (!COUNTER_ID.test(id)) c.out.push(`${where}: カウンター ${id} のIDは英数字と _ だけにしてください`)
}

/** 持ち主の人物（共通の場面なら、どの人物でもよい） */
function castOf(c: Ctx): readonly Cast[] {
  if (c.owner) return c.owner.def.cast
  return [...Object.values(c.data.scenarios).flatMap((s) => s.cast), ...Object.values(c.data.events).flatMap((e) => e.cast)]
}

const hasCast = (c: Ctx) => (id: string) => castOf(c).some((m) => m.id === id)

function checkPlaceCond(cond: Condition, c: Ctx, where: string): void {
  const { data, out } = c
  if ('at' in cond && !data.places[cond.at]) out.push(`${where}: 存在しない場所 ${cond.at}`)
  if ('system' in cond && !data.systems[cond.system]) out.push(`${where}: 存在しない星系 ${cond.system}`)
  if ('stop' in cond) {
    const scenario = scenarioOf(c)
    if (!scenario) out.push(`${where}: 寄港地の条件 stop はシナリオの場面でだけ使えます`)
    else if (!scenario.route.some((r) => 'stop' in r && r.stop === cond.stop)) out.push(`${where}: 存在しない寄港地 ${cond.stop}`)
  }
  if ('job' in cond && !data.world.jobs.some((j) => j.id === cond.job)) out.push(`${where}: 存在しない職業 ${cond.job}`)
  if ('resolved' in cond) {
    const event = data.events[cond.resolved]
    if (!event) out.push(`${where}: 存在しないイベント ${cond.resolved}`)
    else if (cond.is !== undefined && !event.outcomes.some((o) => o.id === cond.is)) out.push(`${where}: ${cond.resolved} に結び ${cond.is} はありません`)
  }
}

export function checkCondition(cond: Condition | undefined, c: Ctx, where: string): void {
  if (!cond) return
  if ('all' in cond) return cond.all.forEach((x) => checkCondition(x, c, where))
  if ('any' in cond) return cond.any.forEach((x) => checkCondition(x, c, where))
  if ('not' in cond) return checkCondition(cond.not, c, where)
  const { data, out } = c
  const scenario = scenarioOf(c)
  if ('item' in cond) checkIds(cond.item, (id) => Boolean(data.items[id]), c, `${where}: 存在しない道具`)
  if ('pick' in cond) {
    const options = scenario ? pickOptions(data, scenario.id)[cond.pick] : undefined
    if (!options) out.push(`${where}: 存在しない抽選項目 ${cond.pick}`)
    else if (!options.some((o) => o.id === cond.is)) out.push(`${where}: ${cond.pick} に ${cond.is} はありません`)
  }
  if ('chapter' in cond && !scenario?.chapters.some((ch) => ch.id === cond.chapter)) out.push(`${where}: 存在しない章 ${cond.chapter}`)
  if ('met' in cond) checkIds(cond.met, hasCast(c), c, `${where}: 存在しない人物`)
  if ('left' in cond) checkIds(cond.left, hasCast(c), c, `${where}: 存在しない人物`)
  if ('seen' in cond) checkSceneRef(cond.seen, c, where)
  if ('counter' in cond) checkCounterId(cond.counter, c, where)
  checkPlaceCond(cond, c, where)
}

function checkStoryEffect(e: Effect, c: Ctx, where: string): void {
  const scenario = scenarioOf(c)
  const ids = (raw: string, exists: (id: string) => boolean, what: string) => checkIds(raw, exists, c, `${where}: 存在しない${what}`)
  if ('chapter' in e) ids(e.chapter, (id) => scenario?.chapters.some((ch) => ch.id === id) ?? false, '章')
  if ('done' in e) ids(e.done, (id) => scenario?.beats.some((b) => b.id === id) ?? false, '物語の場面')
  if ('resolve' in e) {
    const outcome = c.data.outcomes[e.resolve]
    if (!outcome) c.out.push(`${where}: 存在しないイベントの結び ${e.resolve}`)
    else if (c.owner?.kind === 'event' && outcome.event !== c.owner.def.id) c.out.push(`${where}: 結び ${e.resolve} は別のイベントのものです`)
  }
}

export function checkEffect(e: Effect, c: Ctx, where: string): void {
  const { data } = c
  const ids = (raw: string, exists: (id: string) => boolean, what: string) => checkIds(raw, exists, c, `${where}: 存在しない${what}`)
  if ('give' in e) ids(e.give, (id) => Boolean(data.items[id]), '道具')
  if ('take' in e) ids(e.take, (id) => Boolean(data.items[id]), '道具')
  if ('ending' in e) ids(e.ending, (id) => Boolean(data.endings[id]), '結末')
  if ('meet' in e) ids(e.meet, hasCast(c), '人物')
  if ('leave' in e) ids(e.leave, hasCast(c), '人物')
  if ('rejoin' in e) ids(e.rejoin, hasCast(c), '人物')
  if ('note' in e) ids(e.note, (id) => Boolean(data.notes[id]), '日誌の項目')
  if ('goto' in e) checkSceneRef(e.goto, c, where)
  checkStoryEffect(e, c, where)
  if ('counter' in e) {
    checkCounterId(e.counter, c, where)
    if (e.min !== undefined && e.max !== undefined && e.min > e.max) c.out.push(`${where}: カウンター ${e.counter} の min が max より大きい`)
  }
  if ('log' in e) {
    checkPage(e.log, c.sizes, `${where}（選択の記録）`, c.out, LABEL_LIMIT)
    if (e.quote) checkPage(e.quote, c.sizes, `${where}（記録に添える一文）`, c.out)
  }
  if ('if' in e) checkCondition(e.if, c, where)
  if ('then' in e) [...e.then, ...(e.else ?? [])].forEach((x) => checkEffect(x, c, where))
}

export function checkSegments(segments: readonly Segment[], c: Ctx, where: string): void {
  segments.forEach((s, i) => {
    checkPage(s.t, c.sizes, `${where} ${i + 1}ページ目`, c.out)
    if (s.who) checkPage(s.who, c.sizes, `${where} ${i + 1}ページ目の話し手`, c.out, 12)
    checkCondition(s.when, c, where)
  })
}

/** 条件つきの言い回し。どの条件にも合わないと空になるので、条件のない候補を求める。 */
export function checkVariants(variants: readonly Variant[], c: Ctx, where: string, limit?: number): void {
  variants.forEach((v) => {
    checkPage(v.t, c.sizes, where, c.out, limit)
    checkCondition(v.when, c, where)
  })
  if (!variants.some((v) => v.when === undefined)) c.out.push(`${where}: 条件のない候補がありません`)
}
