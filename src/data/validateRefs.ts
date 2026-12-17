import { pickOptions } from '../engine/picks'
import { MAX_NAME_LENGTH } from '../engine/run'
import type { Condition, Effect, GameData, Segment, Story, Variant } from './schema'
import { checkPage, placeholderSizes, type PlaceholderSizes } from './validateText'

/** 選択肢の文字数の上限 */
export const LABEL_LIMIT = 30

/** 検査の文脈。story が null なら共通の場面。 */
export interface Ctx {
  readonly data: GameData
  readonly story: Story | null
  readonly sizes: PlaceholderSizes
  readonly out: string[]
}

export function ctxFor(data: GameData, story: Story | null, out: string[]): Ctx {
  return { data, story, sizes: placeholderSizes(data, story, MAX_NAME_LENGTH), out }
}

/** {identity} などを、ありうる全ての値に展開する */
export function expandId(id: string, data: GameData, story: Story | null): string[] {
  const options = pickOptions(data, story?.id ?? '')
  return [...id.matchAll(/\{([a-z]+)\}/g)].reduce<string[]>((ids, m) => {
    const key = m[1] as string
    const values = (options[key] ?? []).map((o) => o.id)
    return ids.flatMap((i) => (values.length === 0 ? [i] : values.map((v) => i.split(`{${key}}`).join(v))))
  }, [id])
}

/** 場面の持ち主の物語（共通の場面なら null） */
export function ownerOf(sceneId: string, data: GameData): Story | null {
  return Object.values(data.stories).find((s) => sceneId.startsWith(`${s.id}_`)) ?? null
}

/** ID が（抽選結果で展開したうえで）すべて存在するか調べる */
function checkIds(raw: string, exists: (id: string) => boolean, c: Ctx, message: string): void {
  expandId(raw, c.data, c.story).forEach((id) => {
    if (!exists(id)) c.out.push(`${message} ${id}`)
  })
}

export function checkSceneRef(id: string, c: Ctx, where: string): void {
  checkIds(id, (s) => Boolean(c.data.scenes[s]), c, `${where}: 存在しない場面`)
}

/** カウンターのID。{counter:x} で文に出せる字だけ（抽選の {identity} などは使える） */
const COUNTER_ID = /^[A-Za-z0-9_{}]+$/

function checkCounterId(id: string, c: Ctx, where: string): void {
  if (!COUNTER_ID.test(id)) c.out.push(`${where}: カウンター ${id} のIDは英数字と _ だけにしてください`)
}

const hasCast = (c: Ctx) => (id: string) => c.story?.cast.some((m) => m.id === id) ?? false

export function checkCondition(cond: Condition | undefined, c: Ctx, where: string): void {
  if (!cond) return
  if ('all' in cond) return cond.all.forEach((x) => checkCondition(x, c, where))
  if ('any' in cond) return cond.any.forEach((x) => checkCondition(x, c, where))
  if ('not' in cond) return checkCondition(cond.not, c, where)
  const { data, story, out } = c
  if ('item' in cond) checkIds(cond.item, (id) => Boolean(data.items[id]), c, `${where}: 存在しない道具`)
  if ('pick' in cond) {
    const options = pickOptions(data, story?.id ?? '')[cond.pick]
    if (!options) out.push(`${where}: 存在しない抽選項目 ${cond.pick}`)
    else if (!options.some((o) => o.id === cond.is)) out.push(`${where}: ${cond.pick} に ${cond.is} はありません`)
  }
  if ('chapter' in cond && story && !story.chapters.some((ch) => ch.id === cond.chapter)) {
    out.push(`${where}: 存在しない章 ${cond.chapter}`)
  }
  if ('met' in cond && story) checkIds(cond.met, hasCast(c), c, `${where}: 存在しない人物`)
  if ('left' in cond && story) checkIds(cond.left, hasCast(c), c, `${where}: 存在しない人物`)
  if ('seen' in cond) checkSceneRef(cond.seen, c, where)
  if ('area' in cond && !data.areas[cond.area]) out.push(`${where}: 存在しない地図 ${cond.area}`)
  if ('counter' in cond) checkCounterId(cond.counter, c, where)
}

export function checkEffect(e: Effect, c: Ctx, where: string): void {
  const { data, story } = c
  const beatIds = new Set(story?.beats.map((b) => b.id) ?? [])
  const ids = (raw: string, exists: (id: string) => boolean, what: string) => checkIds(raw, exists, c, `${where}: 存在しない${what}`)
  if ('give' in e) ids(e.give, (id) => Boolean(data.items[id]), '道具')
  if ('take' in e) ids(e.take, (id) => Boolean(data.items[id]), '道具')
  if ('ending' in e) ids(e.ending, (id) => Boolean(data.endings[id]), '結末')
  if ('discover' in e) ids(e.discover, (id) => data.world.aliens.some((a) => a.id === id), '異星の存在')
  if ('learn' in e) ids(e.learn, (id) => Boolean(pickOptions(data, story?.id ?? '')[id]), '抽選項目')
  if ('chapter' in e) ids(e.chapter, (id) => story?.chapters.some((ch) => ch.id === id) ?? false, '章')
  if ('done' in e) ids(e.done, (id) => beatIds.has(id), '物語の場面')
  if ('land' in e) ids(e.land, (id) => beatIds.has(id), '物語の場面')
  if ('meet' in e) ids(e.meet, hasCast(c), '人物')
  if ('leave' in e) ids(e.leave, hasCast(c), '人物')
  if ('rejoin' in e) ids(e.rejoin, hasCast(c), '人物')
  if ('goto' in e) checkSceneRef(e.goto, c, where)
  if ('counter' in e) {
    checkCounterId(e.counter, c, where)
    if (e.min !== undefined && e.max !== undefined && e.min > e.max) c.out.push(`${where}: カウンター ${e.counter} の min が max より大きい`)
  }
  if ('event' in e) checkSceneRef(e.else, c, `${where}（出来事が無いとき）`)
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
