import type { TileType } from '../engine/map'
import type { Area, GameData, Point } from './schema'

const NEIGHBORS: readonly (readonly [number, number])[] = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
]

function key(p: Point): string {
  return `${p.x},${p.y}`
}

/** 着陸地点から歩いて行けるマス（物のあるマスは通れない） */
export function reachableTiles(area: Area, tiles: Readonly<Record<string, TileType>>, blocked: Set<string>): Set<string> {
  const seen = new Set<string>([key(area.start)])
  const queue: Point[] = [area.start]
  while (queue.length > 0) {
    const p = queue.shift() as Point
    NEIGHBORS.forEach(([dx, dy]) => {
      const n = { x: p.x + dx, y: p.y + dy }
      const ch = area.rows[n.y]?.[n.x]
      if (ch === undefined || !tiles[ch]?.walkable || blocked.has(key(n)) || seen.has(key(n))) return
      seen.add(key(n))
      queue.push(n)
    })
  }
  return seen
}

function nextToReachable(p: Point, reachable: Set<string>): boolean {
  return NEIGHBORS.some(([dx, dy]) => reachable.has(key({ x: p.x + dx, y: p.y + dy })))
}

export function validateArea(
  area: Area,
  data: GameData,
  out: string[],
  tiles: Readonly<Record<string, TileType>>,
): void {
  const at = `マップ ${area.id}`
  const width = area.rows[0]?.length ?? 0
  area.rows.forEach((row, y) => {
    if (row.length !== width) out.push(`${at}: ${y}行目の幅が ${row.length}（${width} のはず）`)
    ;[...row].forEach((ch, x) => {
      if (!tiles[ch]) out.push(`${at}: (${x},${y}) に未知の地形 '${ch}'`)
    })
  })
  const walkable = (p: Point): boolean => tiles[area.rows[p.y]?.[p.x] ?? '']?.walkable ?? false

  const points: { p: Point; label: string }[] = [
    ...area.objects.map((o) => ({ p: { x: o.x, y: o.y }, label: `物 ${o.id}` })),
    ...Object.entries(area.slots).map(([id, s]) => ({ p: { x: s.x, y: s.y }, label: `場所 ${id}` })),
  ]
  const blocked = new Set<string>()
  points.forEach(({ p, label }) => {
    if (!walkable(p)) out.push(`${at}: ${label} (${p.x},${p.y}) が歩けない地形の上にあります`)
    if (blocked.has(key(p))) out.push(`${at}: ${label} (${p.x},${p.y}) が他の物と重なっています`)
    blocked.add(key(p))
  })
  if (!walkable(area.start)) out.push(`${at}: 開始地点が歩けない地形です`)
  if (blocked.has(key(area.start))) out.push(`${at}: 開始地点に物が置かれています`)

  const reachable = reachableTiles(area, tiles, blocked)
  points.forEach(({ p, label }) => {
    if (!nextToReachable(p, reachable)) out.push(`${at}: ${label} (${p.x},${p.y}) にたどり着けません`)
  })

  area.objects.forEach((o) => {
    if ((o.kind === 'npc' || o.kind === 'thing') && !o.scene) out.push(`${at}: 物 ${o.id} に場面がありません`)
    if (o.scene && !data.scenes[o.scene]) out.push(`${at}: 物 ${o.id} の場面 ${o.scene} がありません`)
  })
  ;(area.shop ?? []).forEach((id) => {
    if (id !== 'fuel' && id !== 'oxygen' && !data.items[id]) out.push(`${at}: 店の品 ${id} が道具にありません`)
  })
  if (area.shop && !area.objects.some((o) => o.kind === 'shop')) out.push(`${at}: 品ぞろえがあるのに店がありません`)
  if (!area.objects.some((o) => o.kind === 'ship')) out.push(`${at}: 船（kind: ship）がありません。宇宙へ戻れません`)
}
