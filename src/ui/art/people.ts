import type { HairStyle, Look, Outfit } from '../../data/schema'
import type { LookKind } from '../../engine/recall'
import type { Dir } from '../../engine/state'
import { drawPerson, playerLook, type PersonLook, type Step } from './figures'
import { hashOf, shade, stamp, type Painter } from './paint'

const SKINS = ['#f1c9a5', '#d9a47a', '#a8724a', '#7a4f32', '#f5dcc4']
const HAIRS = ['#2a1e18', '#5a3a22', '#c8a050', '#e8e0d0', '#8a2a2a', '#3a3a5a']
/** 灰色の服。機械なら目の光を水色にする */
const GREY_CLOTH = '#5a5a6a'
const CLOTHS = ['#3a6ea8', '#a84a3a', '#4a8a5a', '#8a6aa8', '#c89a3a', GREY_CLOTH]

/** 人物の色。ID から決まるので、同じ人はいつも同じ色になる。 */
export interface Colors {
  readonly skin: string
  readonly hair: string
  readonly cloth: string
}

export function colorsFor(id: string, cloth?: string | null): Colors {
  const h = hashOf(id)
  return {
    skin: SKINS[h % SKINS.length] as string,
    hair: HAIRS[(h >>> 3) % HAIRS.length] as string,
    cloth: cloth ?? (CLOTHS[(h >>> 6) % CLOTHS.length] as string),
  }
}

const ROBOT = [
  '.....g......',
  '...gggggg...',
  '...gvvvvg...',
  '...gggggg...',
  '....gddg....',
  '..gccccccg..',
  '..gccccccg..',
  '..g.cccc.g..',
  '....cccc....',
  '....g..g....',
  '....g..g....',
  '...gg..gg...',
]

/** 人の姿の詳しい見た目。書かれていない所は ID から決める（同じ人はいつも同じ姿） */
export function personLookFor(id: string, look: Look | null): PersonLook {
  const c = colorsFor(id, look?.color)
  const h = hashOf(id)
  if (look?.kind === 'alien') {
    return { outfit: look.outfit ?? 'plain', hair: 'bald', kid: false, skin: look.skin ?? look.color ?? '#7ac87a', hairColor: '#000000', cloth: '#6a5a9a' }
  }
  const elder = look?.age === 'elder'
  return {
    outfit: look?.outfit ?? 'plain',
    hair: look?.hair ?? (HAIR_ORDER[(h >>> 9) % HAIR_ORDER.length] as HairStyle),
    kid: look?.age === 'kid',
    skin: look?.skin ?? c.skin,
    hairColor: look?.hairColor ?? (elder ? '#d8d8d0' : c.hair),
    cloth: c.cloth,
  }
}

const HAIR_ORDER: readonly HairStyle[] = ['short', 'long', 'tied', 'short']

/** 地図や船内に立つ、12ドットの小さな姿。人は向きと足踏みのコマで描き分ける */
export function drawFigure(p: Painter, x: number, y: number, id: string, look: Look | null, facing: Dir = 'down', step: Step = 0): void {
  const kind = look?.kind ?? 'human'
  const c = colorsFor(id, look?.color)
  if (kind === 'machine') {
    stamp(p, x, y, ROBOT, { g: '#9aa4b0', v: step === 0 ? '#60e0ff' : '#3aa0c0', d: '#4a5260', c: c.cloth })
    return
  }
  if (kind === 'creature' || kind === 'thing') {
    const bob = step
    p.rect(x + 3, y + 4 + bob, 6, 7 - bob, c.cloth)
    p.rect(x + 4, y + 3 + bob, 4, 1, c.cloth)
    p.rect(x + 4, y + 5 + bob, 2, 2, shade(c.cloth, 1.5))
    if (kind === 'creature') {
      p.put(x + 4, y + 6 + bob, '#111')
      p.put(x + 7, y + 6 + bob, '#111')
    }
    return
  }
  drawPerson(p, x, y, personLookFor(id, look), facing, step)
}

/** 主人公（選んだ服装） */
export function drawPlayer(p: Painter, x: number, y: number, outfit: Outfit = 'suit', facing: Dir = 'down', step: Step = 0): void {
  drawPerson(p, x, y, playerLook(outfit), facing, step)
}

function ellipse(p: Painter, cx: number, cy: number, rx: number, ry: number, color: string): void {
  for (let y = -ry; y <= ry; y++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))))
    p.rect(cx - half, cy + y, half * 2 + 1, 1, color)
  }
}

/** 回想で出す、24ドットの顔 */
export function drawPortrait(p: Painter, id: string, look: LookKind, color: string | null): void {
  const c = colorsFor(id, color)
  p.rect(0, 0, 24, 24, shade(c.cloth, 0.22))
  if (look === 'thing') {
    ellipse(p, 12, 13, 6, 9, shade(c.cloth, 0.8))
    ellipse(p, 12, 14, 3, 5, shade(c.cloth, 1.6))
    p.rect(9, 7, 2, 3, '#ffffff')
    return
  }
  if (look === 'creature') {
    ellipse(p, 12, 15, 9, 7, c.cloth)
    ellipse(p, 9, 14, 2, 2, '#f4f4f4')
    ellipse(p, 15, 14, 2, 2, '#f4f4f4')
    p.put(9, 14, '#111')
    p.put(15, 14, '#111')
    ;[4, 19, 12].forEach((sx, i) => p.rect(sx, 10 + i * 3, 2, 1, shade(c.cloth, 1.4)))
    return
  }
  // 肩
  ellipse(p, 12, 23, 10, 5, look === 'alien' ? '#4a3a6a' : c.cloth)
  if (look === 'machine') {
    p.rect(6, 4, 12, 12, '#9aa4b0')
    p.rect(6, 4, 12, 1, '#c8d0da')
    p.rect(7, 8, 10, 3, shade(c.cloth, 1.5))
    p.rect(11, 1, 1, 3, '#9aa4b0')
    p.put(11, 0, '#ff6b5e')
    p.rect(10, 16, 4, 2, '#6a7480')
    return
  }
  const skin = look === 'alien' ? (color ?? '#7ac87a') : c.skin
  p.rect(10, 15, 4, 3, shade(skin, 0.8))
  ellipse(p, 12, 10, look === 'alien' ? 6 : 5, look === 'alien' ? 7 : 6, skin)
  if (look === 'alien') {
    ellipse(p, 9, 10, 1, 2, '#111')
    ellipse(p, 15, 10, 1, 2, '#111')
    return
  }
  // 髪（ID で形を変える）
  const style = hashOf(id) % 3
  ellipse(p, 12, 6, 6, style === 0 ? 2 : 3, c.hair)
  if (style === 1) {
    p.rect(6, 6, 2, 9, c.hair)
    p.rect(16, 6, 2, 9, c.hair)
  }
  p.rect(10, 10, 1, 1, '#1a1a22')
  p.rect(14, 10, 1, 1, '#1a1a22')
  p.rect(11, 13, 3, 1, shade(skin, 0.7))
  p.put(9, 12, shade(skin, 1.1))
}
