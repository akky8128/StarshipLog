import { SLOT_IDS, type Beat, type PoiKind, type SlotId, type Story } from '../data/schema'
import { checkPicksOnly } from './conditions'
import { pick, type Rng } from './rng'
import type { BeatPlacement, Poi, Sector } from './state'

/** 抽選結果から見て、出番がありうる物語の場面（抽選だけで出番なしと決まるものは除く） */
export function activeBeats(story: Story, picks: Readonly<Record<string, string>>): Beat[] {
  return story.beats.filter((b) => checkPicksOnly(b.when, picks) !== false)
}

/** 出番がありうる場面が好む地図（星域に優先して入れる） */
export function preferredAreas(story: Story, picks: Readonly<Record<string, string>>): string[] {
  return activeBeats(story, picks).flatMap((b) => (typeof b.at === 'object' && 'kind' in b.at ? (b.at.prefer ?? []) : []))
}

/** 相手の場所に近い順に並べた、相手とは別の、降りられる場所 */
function nearestFirst(sector: Sector, partnerId: string | undefined, kind: PoiKind | undefined): Poi[] {
  const partner = sector.pois.find((p) => p.id === partnerId)
  if (!partner) return []
  const dist = (p: Poi): number => Math.hypot(p.x - partner.x, p.y - partner.y)
  return sector.pois
    .filter((p) => p.id !== partner.id && p.kind !== 'signal' && p.area !== null && (kind === undefined || p.kind === kind))
    .sort((a, b) => dist(a) - dist(b))
}

function candidatesFor(beat: Beat, sector: Sector, startPoi: string, placed: Readonly<Record<string, BeatPlacement>>): { all: Poi[]; preferred: Poi[] } {
  const at = beat.at
  if (at === 'start') return { all: sector.pois.filter((p) => p.id === startPoi), preferred: [] }
  if (typeof at === 'string') return { all: sector.pois.filter((p) => p.kind === at), preferred: [] }
  if ('with' in at) return { all: sector.pois.filter((p) => p.id === placed[at.with]?.poi), preferred: [] }
  if ('near' in at) return { all: nearestFirst(sector, placed[at.near]?.poi, at.place), preferred: [] }
  const all = sector.pois.filter((p) => p.kind === at.kind && !(at.awayFromStart && p.id === startPoi))
  return { all, preferred: all.filter((p) => p.area !== null && (at.prefer ?? []).includes(p.area)) }
}

/** 物語の場面を、星域のどこに置くかを決める */
export function placeBeats(
  rng: Rng,
  story: Story,
  sector: Sector,
  startPoi: string,
  picks: Readonly<Record<string, string>> = {},
): Record<string, BeatPlacement> {
  const used = new Map<string, Set<SlotId>>()
  const result: Record<string, BeatPlacement> = {}
  const freeSlots = (poi: Poi): SlotId[] => SLOT_IDS.filter((s) => !(used.get(poi.id)?.has(s) ?? false))
  const take = (poi: Poi): BeatPlacement => {
    if (poi.kind === 'signal') {
      used.set(poi.id, new Set(SLOT_IDS))
      return { poi: poi.id, slot: null }
    }
    const slot = pick(rng, freeSlots(poi))
    used.set(poi.id, new Set([...(used.get(poi.id) ?? []), slot]))
    return { poi: poi.id, slot }
  }
  const isOpen = (p: Poi): boolean => freeSlots(p).length > 0
  activeBeats(story, picks).forEach((beat) => {
    const { all, preferred } = candidatesFor(beat, sector, startPoi, result)
    const openPreferred = preferred.filter(isOpen)
    const openAll = all.filter(isOpen)
    // near は最も近い空いた場所に決める。ほかは空いた候補から運で選ぶ
    const open = openPreferred.length > 0 ? openPreferred : typeof beat.at === 'object' && 'near' in beat.at ? openAll.slice(0, 1) : openAll
    // 同じ種類の場所が満ちていたら、信号ではない別の場所へ逃がす（周を作れないよりよい）
    const spare = open.length > 0 ? open : sector.pois.filter((p) => p.kind !== 'signal' && p.area !== null && isOpen(p))
    if (spare.length === 0) throw new Error(`物語 ${story.id} の場面 ${beat.id} を置く場所がありません`)
    result[beat.id] = take(pick(rng, spare))
  })
  return result
}
