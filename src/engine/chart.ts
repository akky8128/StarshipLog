import type { GameData } from '../data/gameData'
import type { PlaceKind } from '../data/schema'
import type { StarKind } from '../data/schemaWorld'
import { systemLabel } from './names'

// 航海日誌と記録に描く、星図（星系の並び）と星系ごとの軌道図のもとになる表。

/** 図に載せる場所。まだ訪れていなければ、名前と説明は伏せる（null） */
export interface ChartPlace {
  readonly id: string
  readonly kind: PlaceKind
  readonly name: string | null
  readonly desc: string | null
  /** 恒星から何番目の軌道か（1から） */
  readonly rank: number
  readonly color: string
  readonly accent: string
  readonly known: boolean
}

/** 図に載せる星系 */
export interface ChartSystem {
  readonly id: string
  readonly name: string | null
  readonly desc: string | null
  readonly star: StarKind
  readonly x: number
  readonly y: number
  /** 太陽系からの距離（光年。小数1桁） */
  readonly ly: number
  readonly known: boolean
  /** 軌道の数（図の上の並びを、載せる場所の数によらず同じにする） */
  readonly orbits: number
  readonly places: readonly ChartPlace[]
}

/** 訪れた星系と場所 */
export interface ChartKnown {
  readonly systems: readonly string[]
  readonly places: readonly string[]
}

/** 恒星から何番目の軌道か。軌道の大きさが同じ場所（星とその衛星など）は同じ番目 */
export function orbitRank(data: GameData, placeId: string): number {
  const place = data.places[placeId]
  const system = place ? data.systems[place.system] : undefined
  if (!place || !system) return 0
  const orbits = [...new Set(system.places.map((p) => p.orbit))].sort((a, b) => a - b)
  return orbits.indexOf(place.orbit) + 1
}

/**
 * 星図の表を作る。withUnknown が false なら訪れた所だけ（航海日誌）、
 * true なら訪れていない所も名前を伏せて載せる（記録）。
 */
export function starChart(data: GameData, known: ChartKnown, withUnknown: boolean): ChartSystem[] {
  return (
    Object.values(data.systems)
      .flatMap((s) => {
        const seen = known.systems.includes(s.id)
        if (!seen && !withUnknown) return []
        const places = [...s.places]
          .sort((a, b) => a.orbit - b.orbit)
          .flatMap((p): ChartPlace[] => {
            const here = seen && known.places.includes(p.id)
            if (!here && !withUnknown) return []
            const shown = { name: here ? p.name : null, desc: here ? p.desc : null }
            return [{ id: p.id, kind: p.kind, ...shown, rank: orbitRank(data, p.id), color: p.look.color, accent: p.look.accent, known: here }]
          })
        // 星図の座標は太陽系が (0, 0)
        const ly = Math.round(Math.hypot(s.x, s.y) * 10) / 10
        const name = seen ? systemLabel(s.name) : null
        const orbits = new Set(s.places.map((p) => p.orbit)).size
        return [{ id: s.id, name, desc: seen ? s.desc : null, star: s.star, x: s.x, y: s.y, ly, known: seen, orbits, places }]
      })
      // 太陽系から近い順
      .sort((a, b) => a.ly - b.ly)
  )
}
