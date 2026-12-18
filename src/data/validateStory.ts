import { fits, freePool, freeSpecs, layerCap } from '../engine/route'
import { flattenEffects, SITE_ICONS, type Cast } from './schema'
import type { FixedStop, FreeStops, GameEvent, Scenario } from './schemaStory'
import { checkCondition, checkSceneRef, checkSegments, checkVariants, LABEL_LIMIT, type Ctx } from './validateRefs'
import { checkPage } from './validateText'

/** シナリオの言葉に使えない名前（組み込みの差し込み語と同じ名前） */
const BUILTIN_WORDS = new Set(['name', 'ship', 'here', 'system', 'job', 'shiptime', 'hometime', 'shipyears', 'homeyears'])

const isFixed = (spec: FixedStop | FreeStops): spec is FixedStop => 'stop' in spec

function checkCast(cast: readonly Cast[], c: Ctx, at: string): void {
  cast.forEach((m) => {
    checkPage(m.name, c.sizes, `${at} 人物 ${m.id} の名前`, c.out, 12)
    checkPage(m.role, c.sizes, `${at} 人物 ${m.id} の役どころ`, c.out, 16)
    checkSegments(m.epilogue, c, `${at} 人物 ${m.id} の後日談`)
  })
}

function checkFixedStop(spec: FixedStop, c: Ctx, at: string): void {
  const place = c.data.places[spec.place]
  if (!place) c.out.push(`${at}: 存在しない場所 ${spec.place}`)
  else if (place.system !== spec.system) c.out.push(`${at}: 場所 ${spec.place} は星系 ${spec.system} にありません`)
  checkCondition(spec.leaveWhen, c, `${at} 出航の条件`)
  if (spec.leaveText) checkPage(spec.leaveText, c.sizes, `${at} 出航できない時の一言`, c.out)
}

/** 自由な寄港地の候補が足りるか（段の数 × 候補の最少数） */
function checkFreeStops(spec: FreeStops, c: Ctx, at: string): void {
  ;(spec.systems ?? []).forEach((id) => {
    if (!c.data.systems[id]) c.out.push(`${at}: 存在しない星系 ${id}`)
  })
}

/**
 * 1周の航路で同じ場所は2度使わない。前の段がこの段の候補を（後の段に残す分を除いて）最大限に使ったとしても、
 * この段に branches.min か所が残るかを数える。
 */
function checkFreeCapacity(scenario: Scenario, c: Ctx, at: string): void {
  const { min } = c.data.world.branches
  const fixed = new Set(scenario.route.filter(isFixed).map((f) => f.place))
  const specs = freeSpecs(scenario)
  const pools = specs.map((spec) => freePool(spec, scenario, c.data, fixed))
  const caps = pools.map((pool, i) => layerCap(pool, specs.slice(i + 1), scenario, c.data, fixed))
  pools.forEach((pool, i) => {
    const ids = new Set(pool.map((p) => p.id))
    const overlap = (j: number) => (pools[j] ?? []).filter((p) => ids.has(p.id)).map((p) => p.id)
    const before = Array.from({ length: i }, (_, j) => j)
    const upTo = before.reduce((sum, j) => sum + Math.min(caps[j] ?? 0, overlap(j).length), 0)
    const shared = new Set(before.flatMap(overlap)).size
    const left = Math.min(ids.size - Math.min(upTo, shared), caps[i] ?? 0)
    if (left >= min) return
    const why = shared === 0 ? '' : '前の段が候補を使い切ると、'
    c.out.push(`${at} 自由な段 ${i + 1}: ${why}寄港地の候補が足りません（残り${Math.max(0, left)}か所。${min}か所は要ります）`)
  })
}

function checkRoute(scenario: Scenario, c: Ctx, at: string): void {
  const { route } = scenario
  if (!isFixed(route[0] as FixedStop | FreeStops)) c.out.push(`${at}: 航路の最初は固定の寄港地（出発地）にしてください`)
  if (!isFixed(route[route.length - 1] as FixedStop | FreeStops)) c.out.push(`${at}: 航路の最後は固定の寄港地にしてください`)
  const stops = new Set<string>()
  route.forEach((spec, i) => {
    const where = `${at} 航路 ${i + 1}`
    if (!isFixed(spec)) return checkFreeStops(spec, c, where)
    if (stops.has(spec.stop)) c.out.push(`${where}: 寄港地の名前 ${spec.stop} が重複しています`)
    stops.add(spec.stop)
    checkFixedStop(spec, c, where)
  })
  checkFreeCapacity(scenario, c, at)
  const last = route[route.length - 1]
  if (last && isFixed(last) && !scenario.beats.some((b) => b.stop === last.stop)) c.out.push(`${at}: 最後の寄港地 ${last.stop} に物語の場面がありません`)
}

function checkBeats(scenario: Scenario, c: Ctx, at: string): void {
  const stops = new Set(scenario.route.filter(isFixed).map((r) => r.stop))
  const chapters = new Set(scenario.chapters.map((ch) => ch.id))
  const seen = new Set<string>()
  scenario.beats.forEach((b) => {
    const where = `${at} 物語の場面 ${b.id}`
    if (seen.has(b.id)) c.out.push(`${where}: IDが重複しています`)
    seen.add(b.id)
    if (!stops.has(b.stop)) c.out.push(`${where}: 存在しない寄港地 ${b.stop}`)
    ;(Array.isArray(b.chapter) ? b.chapter : [b.chapter]).forEach((ch) => {
      if (!chapters.has(ch)) c.out.push(`${where}: 存在しない章 ${ch}`)
    })
    if (!b.auto && b.icon === undefined) c.out.push(`${where}: 地図に置く場面には icon（置く物の絵）が要ります`)
    if (b.icon !== undefined) checkIcon(b.icon, scenario.cast, c, where)
    checkSceneRef(b.scene, c, where)
    checkCondition(b.when, c, where)
  })
  ;(scenario.transit ?? []).forEach((t) => {
    checkSceneRef(t.scene, c, `${at} 旅の途中 ${t.id}`)
    checkCondition(t.when, c, `${at} 旅の途中 ${t.id}`)
  })
}

function checkShipScene(scenario: Scenario, c: Ctx, at: string): void {
  checkSceneRef(scenario.shipScene, c, `${at} 船内の場面`)
  const scene = c.data.scenes[scenario.shipScene]
  const canLaunch = scene?.choices.some((ch) => flattenEffects(ch.effects).some((e) => 'launch' in e))
  if (scene && !canLaunch) c.out.push(`${at}: 船内の場面に、出航する（launch）選択肢がありません`)
}

export function checkScenario(scenario: Scenario, c: Ctx): void {
  const at = `シナリオ ${scenario.id}`
  const { data, out } = c
  scenario.jobs.forEach((id) => {
    if (!data.world.jobs.some((j) => j.id === id)) out.push(`${at}: 存在しない職業 ${id}`)
  })
  checkPage(scenario.tagline, c.sizes, `${at} あらすじ`, out)
  checkSceneRef(scenario.start.scene, c, `${at} 開始場面`)
  checkShipScene(scenario, c, at)
  Object.keys(scenario.start.items ?? {}).forEach((id) => {
    if (!data.items[id]) out.push(`${at}: 存在しない道具 ${id}`)
  })
  ;(scenario.start.notes ?? []).forEach((id) => {
    if (!data.notes[id]) out.push(`${at}: 存在しない日誌の項目 ${id}`)
  })
  checkRoute(scenario, c, at)
  checkBeats(scenario, c, at)
  scenario.chapters.forEach((ch) => {
    const where = `${at} 章 ${ch.id} の目的`
    if (typeof ch.goal === 'string') checkPage(ch.goal, c.sizes, where, out, LABEL_LIMIT)
    else checkVariants(ch.goal, c, where, LABEL_LIMIT)
  })
  Object.entries(scenario.words ?? {}).forEach(([word, variants]) => {
    if (BUILTIN_WORDS.has(word)) out.push(`${at} 言葉 {${word}}: 組み込みの差し込み語と同じ名前は使えません`)
    checkVariants(variants, c, `${at} 言葉 {${word}}`, LABEL_LIMIT)
  })
  checkCast(scenario.cast, c, at)
  scenario.endings.forEach((e) => checkSegments(e.text, c, `${at} 結末 ${e.id}`))
}

const ICONS: ReadonlySet<string> = new Set(SITE_ICONS)

/** 地図に置く物の絵は、決まった絵か、その物語の登場人物（その人の姿で立つ） */
function checkIcon(icon: string, cast: readonly Cast[] | undefined, c: Ctx, at: string): void {
  if (ICONS.has(icon) || (cast ?? []).some((p) => p.id === icon)) return
  c.out.push(`${at}: 地図に置く絵 ${icon} がありません（SITE_ICONS の名前か、登場人物の ID を書いてください）`)
}

export function checkEvent(event: GameEvent, c: Ctx): void {
  const at = `イベント ${event.id}`
  const { data, out } = c
  ;(event.where.systems ?? []).forEach((id) => {
    if (!data.systems[id]) out.push(`${at}: 存在しない星系 ${id}`)
  })
  ;(event.where.places ?? []).forEach((id) => {
    if (!data.places[id]) out.push(`${at}: 存在しない場所 ${id}`)
  })
  const placeable = Object.values(data.places).some((p) => p.stopover !== false && fits(event.where, p))
  if (!placeable) out.push(`${at}: 置ける寄港地がありません`)
  checkSceneRef(event.scene, c, `${at} 入口の場面`)
  checkCondition(event.when, c, at)
  checkCast(event.cast, c, at)
  checkIcon(event.icon, event.cast, c, at)
  const used = new Set(
    Object.values(data.scenes)
      .filter((s) => s.id.startsWith(`${event.id}_`))
      .flatMap((s) => s.choices.flatMap((ch) => flattenEffects(ch.effects).flatMap((e) => ('resolve' in e ? [e.resolve] : [])))),
  )
  event.outcomes.forEach((o) => {
    if (!used.has(o.id)) out.push(`${at}: 結び ${o.id} を選ぶ場面がありません`)
  })
}
