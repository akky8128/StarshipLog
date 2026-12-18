import type { HairStyle, Outfit } from '../../data/schema'
import type { Dir } from '../../engine/state'
import { shade, stamp, type Painter } from './paint'

// 人の姿（12×12ドット）。頭・胴・脚の3つに分けて、前・後ろ・横の向きごとに描く。
// 横向きは右向きで描き、左向きは左右を反転する。脚は2コマで、足踏みと歩きに使う。

export type View = 'front' | 'back' | 'side'
export type Step = 0 | 1

/** 1人分の見た目。色はすべて #rrggbb */
export interface PersonLook {
  readonly outfit: Outfit
  readonly hair: HairStyle
  readonly kid: boolean
  readonly skin: string
  readonly hairColor: string
  /** 服の主な色 */
  readonly cloth: string
}

// 行の割り当て：頭 0〜4、胴 5〜8、脚 9〜11

const HEADS: Readonly<Record<View, readonly string[]>> = {
  front: ['....hhhh....', '...hhhhhh...', '...hssssh...', '...sesses...', '....ssss....'],
  back: ['....hhhh....', '...hhhhhh...', '...hhhhhh...', '...hhhhhh...', '....ssss....'],
  side: ['....hhhh....', '...hhhhhh...', '...hhhsss...', '...hhsses...', '....hsss....'],
}

const HELMETS: Readonly<Record<View, readonly string[]>> = {
  front: ['....wwww....', '...wvvvvw...', '...wvgvvw...', '...wwwwww...', '....wyyw....'],
  back: ['....wwww....', '...wwwwww...', '...wwwwww...', '...wwwwww...', '....wyyw....'],
  side: ['....wwww....', '...wwwwvv...', '...wwwvgv...', '...wwwwww...', '....wyyw....'],
}

type Bodies = Readonly<Record<View, readonly string[]>>

const BODIES: Readonly<Record<Outfit, Bodies>> = {
  plain: {
    front: ['...cccccc...', '..cccccccc..', '..sccccccs..', '....pppp....'],
    back: ['...cccccc...', '..cccccccc..', '..sccccccs..', '....pppp....'],
    side: ['....cccc....', '....cccc....', '....ccsc....', '....pppp....'],
  },
  overalls: {
    front: ['...acaaca...', '..aaccccaa..', '..sccccccs..', '....cccc....'],
    back: ['...aaccaa...', '..aaccccaa..', '..sccccccs..', '....cccc....'],
    side: ['....acca....', '....cccc....', '....ccsc....', '....cccc....'],
  },
  jacket: {
    front: ['...aaaaaa...', '..cccddccc..', '..sccddccs..', '....pppp....'],
    back: ['...aaaaaa...', '..cccccccc..', '..sccccccs..', '....pppp....'],
    side: ['....aaaa....', '....cccc....', '....ccsc....', '....pppp....'],
  },
  coat: {
    front: ['...dccccd...', '..ccccdccc..', '..sdddddds..', '...cccdcc...'],
    back: ['...cccccc...', '..cccccccc..', '..sccccccs..', '...cccccc...'],
    side: ['....cccc....', '....cccc....', '....ccsc....', '...ccccc....'],
  },
  suit: {
    front: ['...wwyyww...', '..wwwyywww..', '..gwwwwwwg..', '....wwww....'],
    back: ['...wwwwww...', '..wwkkkkww..', '..gwkkkkwg..', '....wwww....'],
    side: ['...kwwww....', '...kwwww....', '...kwwgw....', '....wwww....'],
  },
}

/** 脚の2コマ。前と後ろは片足ずつ上げて足踏みし、横は踏み出しと揃えを繰り返す */
const STEP_FRONT: readonly [readonly string[], readonly string[]] = [
  ['....pp.pp...', '....bb.pp...', '.......bb...'],
  ['....pp.pp...', '....pp.bb...', '....bb......'],
]

const LEGS: Readonly<Record<View, readonly [readonly string[], readonly string[]]>> = {
  front: STEP_FRONT,
  back: STEP_FRONT,
  side: [
    ['....pppp....', '...pp..pp...', '..bb....bb..'],
    ['....pppp....', '.....pp.....', '.....bbb....'],
  ],
}

/** 髪型を、頭の絵に重ねる（ドットの位置） */
const HAIR_MARKS: Readonly<Record<HairStyle, Readonly<Record<View, readonly (readonly [number, number])[]>>>> = {
  short: { front: [], back: [], side: [] },
  long: {
    front: [[3, 3], [8, 3], [3, 4], [8, 4], [3, 5], [8, 5]],
    back: [[3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [4, 5], [5, 5], [6, 5], [7, 5]],
    side: [[3, 4], [4, 4], [3, 5], [4, 5]],
  },
  tied: {
    front: [[2, 1], [9, 1], [2, 2], [9, 2]],
    back: [[2, 1], [9, 1], [2, 2], [9, 2]],
    side: [[2, 1], [2, 2], [1, 3]],
  },
  bald: { front: [], back: [], side: [] },
}

export function viewOf(facing: Dir): View {
  if (facing === 'up') return 'back'
  if (facing === 'down') return 'front'
  return 'side'
}

/** 頭・胴・脚を重ねた12行の絵。子どもは胴を2行縮めて、下にずらす */
export function figureRows(look: Pick<PersonLook, 'outfit' | 'hair' | 'kid'>, view: View, step: Step): string[] {
  const suit = look.outfit === 'suit'
  const rows = [...(suit ? HELMETS : HEADS)[view], ...BODIES[look.outfit][view], ...LEGS[view][step]]
  // 髪型は頭から肩へかかることもあるので、重ねてから描き足す
  ;(suit ? [] : HAIR_MARKS[look.hair][view]).forEach(([x, y]) => {
    const row = rows[y] ?? ''
    rows[y] = `${row.slice(0, x)}h${row.slice(x + 1)}`
  })
  if (!look.kid) return rows
  return ['............', '............', ...rows.filter((_, i) => i !== 5 && i !== 8)]
}

function mirror(rows: readonly string[]): string[] {
  return rows.map((row) => [...row].reverse().join(''))
}

function paletteOf(look: PersonLook): Record<string, string> {
  const hair = look.hair === 'bald' ? shade(look.skin, 0.85) : look.hairColor
  const boots = look.outfit === 'suit' ? '#9aa4b0' : '#3a2418'
  return {
    h: hair,
    s: look.skin,
    e: '#1a1a22',
    c: look.cloth,
    d: shade(look.cloth, 0.6),
    a: look.outfit === 'jacket' ? '#f0e0b0' : '#d8d8d0',
    p: look.outfit === 'overalls' ? look.cloth : look.outfit === 'suit' ? '#f4f1e8' : '#5a5a72',
    b: boots,
    w: '#f4f1e8',
    v: '#3070c0',
    g: look.outfit === 'suit' ? '#9ee8ff' : '#9aa4b0',
    y: '#ffd84a',
    k: '#9aa4b0',
  }
}

/** 人を1人描く。足元に影を落とす */
export function drawPerson(p: Painter, x: number, y: number, look: PersonLook, facing: Dir, step: Step): void {
  const rows = figureRows(look, viewOf(facing), step)
  p.rect(x + 3, y + 11, 6, 1, 'rgba(0,0,0,0.45)')
  stamp(p, x, y, facing === 'left' ? mirror(rows) : rows, paletteOf(look))
}

/** 主人公の服装ごとの色 */
const PLAYER_CLOTH: Readonly<Record<Outfit, string>> = {
  suit: '#f4f1e8',
  overalls: '#e07a30',
  jacket: '#6a7a3a',
  coat: '#7a2a3a',
  plain: '#3a6ea8',
}

export function playerLook(outfit: Outfit): PersonLook {
  return { outfit, hair: 'short', kid: false, skin: '#f1c9a5', hairColor: '#3a2a1e', cloth: PLAYER_CLOTH[outfit] }
}
