import { PAGE_LIMIT, PLACEHOLDER, pageLength } from '../engine/text'
import type { GameData, Story } from './schema'

/** 差し込み語ごとの、ありうる最長の文字数。50文字の判定に使う。 */
export type PlaceholderSizes = ReadonlyMap<string, number>

const COUNTER_SIZE = 3

const longest = (values: readonly string[]): number => Math.max(0, ...values.map((v) => [...v].length))

/** その物語の文章で使える差し込み語と、その最長の長さ。story が null なら共通の場面用。 */
export function placeholderSizes(data: GameData, story: Story | null, nameMax: number): PlaceholderSizes {
  const { world } = data
  const sizes = new Map<string, number>([
    ['name', nameMax],
    ['companion', longest(world.companionNames)],
    ['ship', longest(world.shipNames)],
    ['here', longest(['宇宙', ...Object.values(data.areas).map((a) => a.name)])],
    ['a:name', longest(world.aliens.map((a) => a.name))],
    ['pick:history', longest(world.histories.map((h) => h.name))],
    ['pick:alien', longest(world.aliens.map((a) => a.name))],
    ['pick:persona', longest(world.personas.map((p) => p.name))],
  ])
  const varKeys = world.histories.map((h) => new Set(Object.keys(h.vars)))
  const shared = [...(varKeys[0] ?? [])].filter((k) => varKeys.every((s) => s.has(k)))
  shared.forEach((k) => sizes.set(`v:${k}`, longest(world.histories.map((h) => h.vars[k] ?? ''))))
  if (!story) return sizes
  Object.entries(story.picks).forEach(([key, options]) => sizes.set(`pick:${key}`, longest(options.map((o) => o.name))))
  const areaNames = longest(Object.values(data.areas).map((a) => a.name))
  const siteNames = longest(Object.values(data.areas).flatMap((a) => Object.values(a.slots).map((s) => s.name)))
  story.beats.forEach((b) => {
    sizes.set(`place:${b.id}`, Math.max(areaNames, '正体不明の信号'.length))
    sizes.set(`site:${b.id}`, Math.max(siteNames, areaNames, '正体不明の信号'.length))
  })
  // 物語の言葉は、候補のうち最長のもの。候補の中の差し込み語は、それが取りうる最長の長さで数える
  const base = new Map(sizes)
  Object.entries(story.words ?? {}).forEach(([word, variants]) => {
    sizes.set(word, Math.max(0, ...variants.map((v) => measure(v.t, base).length)))
  })
  return sizes
}

/** 差し込み語を最長の長さで数えた、文の長さ。使えない差し込み語の名前も返す。 */
function measure(text: string, sizes: PlaceholderSizes): { length: number; unknown: string[] } {
  let extra = 0
  const unknown: string[] = []
  for (const m of text.matchAll(PLACEHOLDER)) {
    const key = m[1] as string
    // 数（{counter:x}）は3桁まで、とみなす
    const size = key.startsWith('counter:') ? COUNTER_SIZE : sizes.get(key)
    if (size === undefined) unknown.push(key)
    else extra += size - [...m[0]].length
  }
  return { length: pageLength(text) + extra, unknown }
}

/** 差し込み語が使えるものか、1ページが50文字に収まるかを調べる */
export function checkPage(text: string, sizes: PlaceholderSizes, where: string, out: string[], limit = PAGE_LIMIT): void {
  const { length, unknown } = measure(text, sizes)
  unknown.forEach((key) => out.push(`${where}: 使えない差し込み語 {${key}}`))
  if (length > limit) out.push(`${where}: 1ページが長すぎます（最長で${length}文字。${limit}文字まで）「${text.slice(0, 20)}…」`)
}
