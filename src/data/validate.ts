import type { GameData } from './gameData'
import { flattenEffects, type Choice, type Condition, type Effect, type Scene } from './schema'
import { checkCondition, checkEffect, checkSceneRef, checkSegments, ctxFor, expandId, LABEL_LIMIT, ownerOf, type Ctx, type Owner } from './validateRefs'
import { checkEvent, checkScenario } from './validateStory'
import { checkPage } from './validateText'

export { expandId, LABEL_LIMIT, ownerOf } from './validateRefs'

/** 1つの場面に書けるページの数 */
export const MAX_SCENE_PAGES = 7

/** 「X でない」の書き方をそろえる（{flag, is:false} と {not:{flag}} を同じに扱う） */
export function normalize(cond: Condition): Condition {
  if ('not' in cond) {
    const inner = normalize(cond.not)
    return 'not' in inner ? inner.not : { not: inner }
  }
  if ('flag' in cond) return cond.is === false ? { not: { flag: cond.flag } } : { flag: cond.flag }
  if ('item' in cond) return cond.has === false ? { not: { item: cond.item } } : { item: cond.item }
  if ('seen' in cond) return cond.is === false ? { not: { seen: cond.seen } } : { seen: cond.seen }
  if ('landed' in cond) return cond.landed ? { landed: true } : { not: { landed: true } }
  return cond
}

/** 選択肢が全部隠れたり選べなくなったりしないか（無条件の選択肢か、X と not X の組があればよい） */
function hasFallback(choices: readonly Choice[]): boolean {
  const open = choices.filter((ch) => ch.require === undefined).map((ch) => ch.when)
  if (open.some((w) => w === undefined)) return true
  const keys = new Set(open.map((w) => JSON.stringify(normalize(w as Condition))))
  return open.some((w) => {
    const n = normalize(w as Condition)
    return 'not' in n && keys.has(JSON.stringify(n.not))
  })
}

/** 入った時の効果で使えない、場面や場所を動かす効果 */
const MOVE_KEYS = ['ending', 'launch', 'shop', 'goto'] as const

function checkEnter(scene: Scene, c: Ctx, at: string): void {
  ;(scene.enter ?? []).forEach((e) => checkEffect(e, c, `${at} 入った時の効果`))
  flattenEffects(scene.enter).forEach((e) => {
    const key = MOVE_KEYS.find((k) => k in e)
    if (key) c.out.push(`${at}: 入った時の効果に、場面や場所を動かす効果（${key}）は使えません`)
  })
}

function checkScene(scene: Scene, c: Ctx): void {
  const at = `場面 ${scene.id}`
  checkSegments(scene.text, c, at)
  if (scene.text.length > MAX_SCENE_PAGES) c.out.push(`${at}: ページが多すぎます（${scene.text.length}ページ。${MAX_SCENE_PAGES}ページまで）`)
  if (!hasFallback(scene.choices)) c.out.push(`${at}: 必ず選べる選択肢がありません`)
  checkEnter(scene, c, at)
  scene.choices.forEach((ch, i) => {
    const where = `${at} 選択肢${i + 1}`
    checkPage(ch.label, c.sizes, where, c.out, LABEL_LIMIT)
    checkCondition(ch.when, c, where)
    checkCondition(ch.require, c, where)
    ;(ch.effects ?? []).forEach((e) => checkEffect(e, c, where))
    if (ch.next) checkSceneRef(ch.next, c, where)
  })
}

function effectLinks(effects: readonly Effect[] | undefined, data: GameData, owner: Owner | null): string[] {
  return flattenEffects(effects).flatMap((e) => ('goto' in e ? expandId(e.goto, data, owner) : []))
}

/** 場面から行ける先（次の場面、goto） */
function sceneLinks(scene: Scene, data: GameData): string[] {
  const owner = ownerOf(scene.id, data)
  return scene.choices.flatMap((ch) => [...(ch.next ? expandId(ch.next, data, owner) : []), ...effectLinks(ch.effects, data, owner)])
}

function rootScenes(data: GameData): string[] {
  const { world } = data
  return [
    world.mishaps.fuel,
    world.mishaps.wounds,
    ...Object.values(data.items).flatMap((item) => effectLinks(item.use, data, null)),
    ...Object.values(data.places).flatMap((p) => (p.people ?? []).map((o) => o.scene)),
    ...Object.values(data.events).map((e) => e.scene),
    ...Object.values(data.scenarios).flatMap((s) => {
      const owner: Owner = { kind: 'scenario', def: s }
      return [
        s.start.scene,
        s.shipScene,
        ...s.beats.flatMap((b) => expandId(b.scene, data, owner)),
        ...(s.transit ?? []).flatMap((t) => expandId(t.scene, data, owner)),
      ]
    }),
  ]
}

/** どこからも入れない場面を探す */
function checkReachable(data: GameData, out: string[]): void {
  const seen = new Set<string>()
  const queue = rootScenes(data)
  while (queue.length > 0) {
    const id = queue.pop() as string
    const scene = data.scenes[id]
    if (seen.has(id) || !scene) continue
    seen.add(id)
    queue.push(...sceneLinks(scene, data))
  }
  Object.keys(data.scenes).forEach((id) => {
    if (!seen.has(id)) out.push(`場面 ${id}: どこからも入れません`)
  })
}

/** 物語の流れの抜け（入れない章、たどり着けない結末）を探す */
function checkFlow(data: GameData, out: string[]): void {
  const effects = Object.values(data.scenes).flatMap((s) => {
    const owner = ownerOf(s.id, data)
    return s.choices.flatMap((ch) => flattenEffects(ch.effects).map((e) => ({ e, owner })))
  })
  const endingIds = effects.flatMap(({ e, owner }) => ('ending' in e ? expandId(e.ending, data, owner) : []))
  const usedEndings = new Set([data.world.mishaps.ending, ...endingIds])
  Object.keys(data.endings).forEach((id) => {
    if (!usedEndings.has(id)) out.push(`結末 ${id}: どの場面からもたどり着けません`)
  })
  Object.values(data.scenarios).forEach((scenario) => {
    const owner: Owner = { kind: 'scenario', def: scenario }
    const entered = new Set(effects.flatMap(({ e, owner: o }) => (o?.def.id === scenario.id && 'chapter' in e ? expandId(e.chapter, data, owner) : [])))
    scenario.chapters.slice(1).forEach((ch) => {
      if (!entered.has(ch.id)) out.push(`シナリオ ${scenario.id}: 章 ${ch.id} に進む選択肢がありません`)
    })
    scenario.chapters.forEach((ch) => {
      const hasBeat = scenario.beats.some((b) => (Array.isArray(b.chapter) ? b.chapter : [b.chapter]).includes(ch.id))
      if (!hasBeat) out.push(`シナリオ ${scenario.id}: 章 ${ch.id} に物語の場面がありません`)
    })
  })
}

function checkWorld(data: GameData, out: string[]): void {
  const { world } = data
  const c = ctxFor(data, null, out)
  checkSceneRef(world.mishaps.fuel, c, '世界設定 燃料切れの場面')
  checkSceneRef(world.mishaps.wounds, c, '世界設定 大けがの場面')
  if (!data.endings[world.mishaps.ending]) out.push(`世界設定: 存在しない結末 ${world.mishaps.ending}`)
  world.startNotes.forEach((id) => {
    if (!data.notes[id]) out.push(`世界設定: 存在しない日誌の項目 ${id}`)
  })
  world.endings.forEach((e) => checkSegments(e.text, c, `結末 ${e.id}`))
  world.jobs.forEach((job) => {
    if (!Object.values(data.scenarios).some((s) => s.jobs.includes(job.id))) out.push(`職業 ${job.id}: 合うシナリオがありません`)
    Object.keys(job.bonus?.items ?? {}).forEach((id) => {
      if (!data.items[id]) out.push(`職業 ${job.id}: 存在しない道具 ${id}`)
    })
  })
}

const SUPPLIES = new Set(['fuel', 'oxygen'])

function checkPlaces(data: GameData, out: string[]): void {
  const c = ctxFor(data, null, out)
  Object.values(data.places).forEach((p) => {
    const at = `場所 ${p.id}`
    ;(p.shop ?? []).forEach((id) => {
      if (!SUPPLIES.has(id) && !data.items[id]) out.push(`${at}: 店に存在しない品 ${id}`)
    })
    ;(p.people ?? []).forEach((o) => {
      if (o.kind === 'thing' && !o.icon) out.push(`${at} ${o.id}: 物（thing）には icon（物の絵）が要ります`)
      checkSceneRef(o.scene, c, `${at} ${o.id}`)
      checkCondition(o.when, c, `${at} ${o.id}`)
    })
    ;(p.arrival ?? []).forEach((s, i) => checkPage(s.t, c.sizes, `${at} 到着 ${i + 1}`, out))
    if (p.timeWarp) checkPage(p.timeWarp.text, c.sizes, `${at} 時の歪み`, out)
  })
}

function checkItems(data: GameData, out: string[]): void {
  const c = ctxFor(data, null, out)
  Object.values(data.items).forEach((item) => {
    if (item.kind === 'consumable' && !item.use) out.push(`道具 ${item.id}: 消耗品に use がありません`)
    ;(item.use ?? []).forEach((e) => checkEffect(e, c, `道具 ${item.id}`))
  })
}

/** 人物のIDは、シナリオとイベントをまたいで重ならないようにする（同じ周に出会うことがあるため） */
function checkCastIds(data: GameData, out: string[]): void {
  const owners = new Map<string, string>()
  const all = [...Object.values(data.scenarios), ...Object.values(data.events)]
  all.forEach((s) =>
    s.cast.forEach((m) => {
      const other = owners.get(m.id)
      if (other) out.push(`人物 ${m.id}: ${other} と ${s.id} で重なっています`)
      owners.set(m.id, s.id)
    }),
  )
}

/** ゲームデータの矛盾をすべて洗い出す。空の配列なら問題なし。 */
export function validateData(data: GameData): string[] {
  const out: string[] = []
  Object.values(data.scenes).forEach((scene) => checkScene(scene, ctxFor(data, ownerOf(scene.id, data), out)))
  Object.values(data.scenarios).forEach((s) => checkScenario(s, ctxFor(data, { kind: 'scenario', def: s }, out)))
  Object.values(data.events).forEach((e) => checkEvent(e, ctxFor(data, { kind: 'event', def: e }, out)))
  checkWorld(data, out)
  checkPlaces(data, out)
  checkItems(data, out)
  checkCastIds(data, out)
  checkFlow(data, out)
  checkReachable(data, out)
  return out
}
