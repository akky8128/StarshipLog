import type { Beat, Story } from './schema'
import { checkCondition, checkSceneRef, checkSegments, checkVariants, LABEL_LIMIT, type Ctx } from './validateRefs'
import { checkPage } from './validateText'

/** with の相手は先に書いた、信号ではない場面（信号は場所をまるごと使うので、隣に置けない） */
function checkWith(partnerId: string, story: Story, seen: ReadonlySet<string>, c: Ctx, where: string): void {
  if (!seen.has(partnerId)) return void c.out.push(`${where}: with には先に書いた場面を指定してください`)
  const partner = story.beats.find((b) => b.id === partnerId)?.at
  const onSignal = partner === 'signal' || (typeof partner === 'object' && 'kind' in partner && partner.kind === 'signal')
  if (onSignal) c.out.push(`${where}: with の相手 ${partnerId} は信号の場面なので、隣に置けません`)
}

/** 物語の言葉に使えない名前（組み込みの差し込み語と同じ名前） */
const BUILTIN_WORDS = new Set(['name', 'companion', 'ship', 'here'])

function checkBeat(b: Beat, story: Story, seen: ReadonlySet<string>, c: Ctx): void {
  const where = `物語 ${story.id} 物語の場面 ${b.id}`
  const chapterIds = new Set(story.chapters.map((ch) => ch.id))
  ;(Array.isArray(b.chapter) ? b.chapter : [b.chapter]).forEach((ch) => {
    if (!chapterIds.has(ch)) c.out.push(`${where}: 存在しない章 ${ch}`)
  })
  const at = b.at
  if (typeof at === 'object' && 'with' in at) checkWith(at.with, story, seen, c, where)
  if (typeof at === 'object' && 'near' in at && !seen.has(at.near)) c.out.push(`${where}: near には先に書いた場面を指定してください`)
  if (typeof at === 'object' && 'kind' in at) {
    ;(at.prefer ?? []).forEach((id) => {
      const area = c.data.areas[id]
      if (!area) c.out.push(`${where}: 存在しない地図 ${id}`)
      else if (area.kind !== at.kind) c.out.push(`${where}: 地図 ${id} は ${at.kind} ではありません`)
    })
  }
  if (seen.has(b.id)) c.out.push(`${where}: IDが重複しています`)
  checkSceneRef(b.scene, c, where)
  checkCondition(b.when, c, where)
}

function checkClosures(story: Story, c: Ctx): void {
  ;(story.closures ?? []).forEach((cl, i) => {
    const where = `物語 ${story.id} 封鎖 ${i + 1}`
    const target = cl.at
    if (typeof target === 'object' && 'beat' in target && !story.beats.some((b) => b.id === target.beat)) {
      c.out.push(`${where}: 存在しない物語の場面 ${target.beat}`)
    }
    if (typeof target === 'object' && 'area' in target && !c.data.areas[target.area]) c.out.push(`${where}: 存在しない地図 ${target.area}`)
    checkCondition(cl.when, c, where)
    checkPage(cl.text, c.sizes, where, c.out)
  })
}

export function checkStory(story: Story, c: Ctx): void {
  const at = `物語 ${story.id}`
  const { data, out } = c
  if (!data.areas[story.start.area]) out.push(`${at}: 存在しない開始地点 ${story.start.area}`)
  checkSceneRef(story.start.scene, c, `${at} 開始場面`)
  checkSceneRef(story.shipScene, c, `${at} 船内の場面`)
  if (story.adriftScene) checkSceneRef(story.adriftScene, c, `${at} 漂流の場面`)
  Object.keys(story.start.items ?? {}).forEach((id) => {
    if (!data.items[id]) out.push(`${at}: 存在しない道具 ${id}`)
  })
  story.chapters.forEach((ch) => {
    const where = `${at} 章 ${ch.id} の目的`
    if (typeof ch.goal === 'string') checkPage(ch.goal, c.sizes, where, out, LABEL_LIMIT)
    else checkVariants(ch.goal, c, where, LABEL_LIMIT)
  })
  Object.entries(story.words ?? {}).forEach(([word, variants]) => {
    if (BUILTIN_WORDS.has(word)) out.push(`${at} 言葉 {${word}}: 組み込みの差し込み語と同じ名前は使えません`)
    checkVariants(variants, c, `${at} 言葉 {${word}}`, LABEL_LIMIT)
  })
  const seen = new Set<string>()
  story.beats.forEach((b) => {
    checkBeat(b, story, seen, c)
    seen.add(b.id)
  })
  story.events.forEach((e) => {
    checkSceneRef(e.scene, c, `${at} 出来事 ${e.id}`)
    checkCondition(e.when, c, `${at} 出来事 ${e.id}`)
  })
  checkClosures(story, c)
  story.cast.forEach((m) => {
    checkPage(m.name, c.sizes, `${at} 人物 ${m.id} の名前`, out, 12)
    checkPage(m.role, c.sizes, `${at} 人物 ${m.id} の役どころ`, out, 20)
    checkSegments(m.epilogue, c, `${at} 人物 ${m.id} の後日談`)
  })
  story.endings.forEach((e) => checkSegments(e.text, c, `結末 ${e.id}`))
}
