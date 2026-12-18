import { PAGE_LIMIT, PLACEHOLDER, pageLength } from '../engine/text'
import type { GameData } from './gameData'
import type { Scenario } from './schemaStory'

/** 差し込み語ごとの、ありうる最長の文字数。50文字の判定に使う。 */
export type PlaceholderSizes = ReadonlyMap<string, number>

/** {counter:x} は3桁まで、とみなす */
const COUNTER_SIZE = 3
/** 「12年11か月」のような時計の書き方の最長 */
const CLOCK_SIZE = 7
const YEARS_SIZE = 3

const longest = (values: readonly string[]): number => Math.max(0, ...values.map((v) => [...v].length))

/** その物語の文章で使える差し込み語と、その最長の長さ。scenario が null ならイベントや共通の場面用。 */
export function placeholderSizes(data: GameData, scenario: Scenario | null, nameMax: number): PlaceholderSizes {
  const { world } = data
  const places = Object.values(data.places)
  const sizes = new Map<string, number>([
    ['name', nameMax],
    ['ship', longest(world.shipNames)],
    ['here', longest(places.map((p) => p.name))],
    ['system', longest(Object.values(data.systems).map((s) => s.name))],
    ['job', longest(world.jobs.map((j) => j.name))],
    ['shiptime', CLOCK_SIZE],
    ['hometime', CLOCK_SIZE],
    ['shipyears', YEARS_SIZE],
    ['homeyears', YEARS_SIZE],
  ])
  if (!scenario) return sizes
  scenario.route.forEach((r) => {
    if (!('stop' in r)) return
    sizes.set(`stop:${r.stop}`, [...(data.places[r.place]?.name ?? '')].length)
    sizes.set(`sys:${r.stop}`, [...(data.systems[r.system]?.name ?? '')].length)
  })
  Object.entries(scenario.picks ?? {}).forEach(([key, options]) => sizes.set(`pick:${key}`, longest(options.map((o) => o.name))))
  // シナリオの言葉は、候補のうち最長のもの。候補の中の差し込み語は、それが取りうる最長の長さで数える
  const base = new Map(sizes)
  Object.entries(scenario.words ?? {}).forEach(([word, variants]) => {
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
