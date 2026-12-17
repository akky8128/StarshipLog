/**
 * ドット絵の定義。1文字が1ドット。'.' は透明。
 * 色は PALETTE の文字で指定する。
 */
export const PALETTE: Readonly<Record<string, string>> = {
  w: '#f4f1e8',
  l: '#b8c4d6',
  g: '#6f7d92',
  d: '#3a4252',
  k: '#1a1e28',
  r: '#e0503a',
  o: '#f0a030',
  y: '#ffe070',
  c: '#60e0ff',
  b: '#3070c0',
  p: '#a070e0',
  m: '#5a3a28',
}

export type Sprite = readonly string[]

/** 自分の船（右向き） */
export const SHIP: Sprite = [
  '...........',
  '..dd.......',
  '..lgd......',
  '...lggd....',
  '.dlwwwlgd..',
  'dgwcwwwwwld',
  '.dlwwwlgd..',
  '...lggd....',
  '..lgd......',
  '..dd.......',
  '...........',
]

export const STATION: Sprite = [
  '.....d.....',
  '....dld....',
  '.bb.dld.bb.',
  '.bbdlwldbb.',
  '.bbdlclddbb',
  'dlllwcwllld',
  'bbddlcld.bb',
  '.bbdlwldbb.',
  '.bb.dld.bb.',
  '....dld....',
  '.....d.....',
]

export const WRECK: Sprite = [
  '...........',
  '.d.....d...',
  '..dg..dgd..',
  '...ggdgld..',
  '.dlgwg..d..',
  'dgw.wgg....',
  '.dg.rgl.d..',
  '...dgdgd...',
  '..dd...gd..',
  '.d......d..',
  '...........',
]

/** スプライトを、角度 angle だけ回した形で1ドットずつ返す（最近傍で回す） */
export function rotatedPixels(sprite: Sprite, angle: number): { dx: number; dy: number; color: string }[] {
  const size = sprite.length
  const half = (size - 1) / 2
  const cos = Math.cos(-angle)
  const sin = Math.sin(-angle)
  const out: { dx: number; dy: number; color: string }[] = []
  const reach = Math.ceil(half * 1.5)
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const sx = Math.round(dx * cos - dy * sin + half)
      const sy = Math.round(dx * sin + dy * cos + half)
      const ch = sprite[sy]?.[sx]
      const color = ch ? PALETTE[ch] : undefined
      if (color) out.push({ dx, dy, color })
    }
  }
  return out
}
