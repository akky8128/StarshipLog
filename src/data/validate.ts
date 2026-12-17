import { TILES } from '../engine/map'
import { MAX_NAME_LENGTH } from '../engine/run'
import { flattenEffects, type Choice, type Condition, type Effect, type GameData, type Scene, type Story } from './schema'
import { validateArea } from './validateArea'
import { checkCondition, checkEffect, checkSceneRef, checkSegments, ctxFor, expandId, LABEL_LIMIT, ownerOf, type Ctx } from './validateRefs'
import { checkStory } from './validateStory'
import { checkPage, placeholderSizes } from './validateText'

export { expandId, LABEL_LIMIT, ownerOf } from './validateRefs'

/** 「X でない」の書き方をそろえる（{flag, is:false} と {not:{flag}} を同じに扱う） */
export function normalize(cond: Condition): Condition {
  if ('not' in cond) {
    const inner = normalize(cond.not)
    return 'not' in inner ? inner.not : { not: inner }
  }
  if ('flag' in cond) return cond.is === false ? { not: { flag: cond.flag } } : { flag: cond.flag }
  if ('item' in cond) return cond.has === false ? { not: { item: cond.item } } : { item: cond.item }
  if ('seen' in cond) return cond.is === false ? { not: { seen: cond.seen } } : { seen: cond.seen }
  if ('docked' in cond) return cond.docked ? { docked: true } : { not: { docked: true } }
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
const MOVE_KEYS = ['ending', 'launch', 'land', 'shop', 'goto', 'event'] as const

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

/** 効果から行ける先の場面（goto、出来事が無いときの場面） */
function effectLinks(effects: readonly Effect[] | undefined, data: GameData, story: Story | null): string[] {
  return flattenEffects(effects).flatMap((e) => {
    if ('event' in e) return expandId(e.else, data, story)
    if ('goto' in e) return expandId(e.goto, data, story)
    return []
  })
}

/** 場面から行ける先（次の場面、goto、出来事が無いときの場面） */
function sceneLinks(scene: Scene, data: GameData): string[] {
  const story = ownerOf(scene.id, data)
  return scene.choices.flatMap((ch) => [...(ch.next ? expandId(ch.next, data, story) : []), ...effectLinks(ch.effects, data, story)])
}

/** どこからも入れない場面を探す */
function checkReachable(data: GameData, out: string[]): void {
  const { world } = data
  const roots = [
    world.adriftScene,
    ...world.events.map((e) => e.scene),
    ...Object.values(data.items).flatMap((item) => effectLinks(item.use, data, null)),
    ...Object.values(data.areas).flatMap((a) => a.objects.flatMap((o) => (o.scene ? [o.scene] : []))),
    ...Object.values(data.stories).flatMap((s) => [
      s.start.scene,
      s.shipScene,
      ...(s.adriftScene ? [s.adriftScene] : []),
      ...s.beats.flatMap((b) => expandId(b.scene, data, s)),
      ...s.events.flatMap((e) => expandId(e.scene, data, s)),
    ]),
  ]
  const seen = new Set<string>()
  const queue = [...roots]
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
    const story = ownerOf(s.id, data)
    return s.choices.flatMap((ch) => flattenEffects(ch.effects).map((e) => ({ e, story })))
  })
  const endingIds = effects.flatMap(({ e, story }) => ('ending' in e ? expandId(e.ending, data, story) : []))
  const usedEndings = new Set([...Object.values(data.world.deathEndings), ...endingIds])
  Object.keys(data.endings).forEach((id) => {
    if (!usedEndings.has(id)) out.push(`結末 ${id}: どの場面からもたどり着けません`)
  })
  Object.values(data.stories).forEach((story) => {
    const entered = new Set(effects.flatMap(({ e, story: s }) => (s?.id === story.id && 'chapter' in e ? expandId(e.chapter, data, story) : [])))
    story.chapters.slice(1).forEach((ch) => {
      if (!entered.has(ch.id)) out.push(`物語 ${story.id}: 章 ${ch.id} に進む選択肢がありません`)
    })
    story.chapters.forEach((ch) => {
      const hasBeat = story.beats.some((b) => (Array.isArray(b.chapter) ? b.chapter : [b.chapter]).includes(ch.id))
      if (!hasBeat) out.push(`物語 ${story.id}: 章 ${ch.id} に物語の場面がありません`)
    })
  })
}

function checkWorld(data: GameData, out: string[]): void {
  const { world } = data
  const c = ctxFor(data, null, out)
  ;(['planet', 'station', 'wreck'] as const).forEach((kind) => {
    world.areaPools[kind].forEach((id) => {
      const area = data.areas[id]
      if (!area) out.push(`世界設定: 存在しない地図 ${id}`)
      else if (area.kind !== kind) out.push(`世界設定: 地図 ${id} は ${kind} ではありません`)
    })
    if (world.areaPools[kind].length < world.sector.counts[kind] + 1) {
      out.push(`世界設定: ${kind} の地図が足りません（開始地点と重なっても数が揃うように）`)
    }
  })
  checkSceneRef(world.adriftScene, c, '世界設定 漂流の場面')
  Object.values(world.deathEndings).forEach((id) => {
    if (!data.endings[id]) out.push(`世界設定: 存在しない結末 ${id}`)
  })
  world.events.forEach((e) => {
    checkSceneRef(e.scene, c, `共通の出来事 ${e.id}`)
    checkCondition(e.when, c, `共通の出来事 ${e.id}`)
  })
  world.endings.forEach((e) => checkSegments(e.text, c, `結末 ${e.id}`))
}

function checkItems(data: GameData, out: string[]): void {
  const c = ctxFor(data, null, out)
  Object.values(data.items).forEach((item) => {
    if (item.kind === 'consumable' && !item.use) out.push(`道具 ${item.id}: 消耗品に use がありません`)
    ;(item.use ?? []).forEach((e) => checkEffect(e, c, `道具 ${item.id}`))
  })
}

/** ゲームデータの矛盾をすべて洗い出す。空の配列なら問題なし。 */
export function validateData(data: GameData): string[] {
  const out: string[] = []
  Object.values(data.scenes).forEach((scene) => checkScene(scene, ctxFor(data, ownerOf(scene.id, data), out)))
  Object.values(data.stories).forEach((story) => checkStory(story, ctxFor(data, story, out)))
  Object.values(data.areas).forEach((area) => {
    validateArea(area, data, out, TILES)
    ;(area.arrival ?? []).forEach((s, i) => checkPage(s.t, placeholderSizes(data, null, MAX_NAME_LENGTH), `地図 ${area.id} 到着 ${i + 1}`, out))
  })
  checkWorld(data, out)
  checkItems(data, out)
  checkFlow(data, out)
  checkReachable(data, out)
  return out
}
