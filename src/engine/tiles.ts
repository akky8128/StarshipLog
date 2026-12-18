/** 地上の地図の1マスの種類 */
export interface TileType {
  readonly glyph: string
  readonly walkable: boolean
  /** 町や扉の上では酸素が減らない */
  readonly safe: boolean
  readonly hazard: boolean
  readonly className: string
}

export const TILES: Readonly<Record<string, TileType>> = {
  '.': { glyph: '・', walkable: true, safe: false, hazard: false, className: 'ground' },
  '*': { glyph: '＊', walkable: true, safe: false, hazard: false, className: 'deco' },
  '%': { glyph: '※', walkable: true, safe: false, hazard: true, className: 'hazard' },
  b: { glyph: '＝', walkable: true, safe: false, hazard: false, className: 'bridge' },
  '=': { glyph: '・', walkable: true, safe: true, hazard: false, className: 'floor' },
  '+': { glyph: '門', walkable: true, safe: true, hazard: false, className: 'door' },
  '^': { glyph: '山', walkable: false, safe: false, hazard: false, className: 'mountain' },
  '~': { glyph: '〜', walkable: false, safe: false, hazard: false, className: 'sea' },
  '#': { glyph: '■', walkable: false, safe: false, hazard: false, className: 'wall' },
}

export function tileOf(rows: readonly string[], x: number, y: number): TileType | null {
  const ch = rows[y]?.[x]
  return ch === undefined ? null : (TILES[ch] ?? null)
}

export function isWalkable(rows: readonly string[], x: number, y: number): boolean {
  return tileOf(rows, x, y)?.walkable ?? false
}
