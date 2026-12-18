import type { PlacedObject } from '../../engine/map'
import type { Point } from '../../data/schema'
import type { Dir } from '../../engine/state'
import type { Step } from './figures'
import { ICON_ART, crate, drawSiteGlow, drawSiteMark, type Draw } from './icons'
import { hashOf, stamp, type Painter } from './paint'
import { drawFigure } from './people'
import { TILE } from './tiles'

const SHIP = [
  '............',
  '.....ww.....',
  '....wccw....',
  '....wccw....',
  '...wwwwww...',
  '..wwgwwgww..',
  '.wwwwwwwwww.',
  '.gwwwwwwwwg.',
  '.g.wwwwww.g.',
  '...g.oo.g...',
  '.....oo.....',
  '............',
]

const SHOP = [
  '.rrrrrrrrrr.',
  'rwrwrwrwrwrw',
  'rwrwrwrwrwrw',
  '.d........d.',
  '.d..yy....d.',
  '.d.yyyy...d.',
  '.dmmmmmmmmd.',
  '.mllllllllm.',
  '.mmmmmmmmmm.',
  '.m........m.',
  '.m........m.',
  '............',
]

/** 物語の場所：床をほのかに光らせ、物の絵か、そこで待つ人の姿を描く（「！」は最後に重ねる） */
function drawSite(p: Painter, obj: PlacedObject, x: number, y: number, frame: number, player: Point): void {
  drawSiteGlow(p, x, y, frame, TILE)
  if (obj.look) return drawFigure(p, x, y, obj.id, obj.look, facingToward(obj, player), (frame % 2) as Step)
  iconArt(obj.icon)(p, x, y, frame)
}

function iconArt(icon: string | undefined): Draw {
  return (icon && (ICON_ART as Readonly<Record<string, Draw>>)[icon]) || crate
}

/** 人は、主人公が隣のマスにいればそちらを向く（話しかけると振り向く）。いなければ前を向く */
export function facingToward(obj: Point, player: Point): Dir {
  const dx = player.x - obj.x
  const dy = player.y - obj.y
  if (Math.abs(dx) + Math.abs(dy) !== 1) return 'down'
  if (dx !== 0) return dx > 0 ? 'right' : 'left'
  return dy > 0 ? 'down' : 'up'
}

/** 地図の上の物を1つ描く。人はその場で足踏みする */
export function drawObject(p: Painter, obj: PlacedObject, frame: number, player: Point): void {
  const x = obj.x * TILE
  const y = obj.y * TILE
  if (obj.kind === 'site') return drawSite(p, obj, x, y, frame, player)
  if (obj.kind === 'ship') return stamp(p, x, y, SHIP, { w: '#e8ecf4', c: '#60e0ff', g: '#6f7d92', o: frame % 2 === 0 ? '#f0a030' : '#e0503a' })
  if (obj.kind === 'shop') return stamp(p, x, y, SHOP, { r: '#e0503a', w: '#f4f1e8', d: '#5a3a28', y: '#ffe070', m: '#8a5a3a', l: '#c89a5a' })
  if (obj.kind === 'npc') return drawFigure(p, x, y, obj.id, obj.look ?? null, facingToward(obj, player), ((frame + hashOf(obj.id)) % 2) as Step)
  return iconArt(obj.icon)(p, x, y, frame)
}

/** 物語の場所の上に「！」を浮かべる（人や物の上に重なるよう、最後に描く） */
export function drawSiteMarks(p: Painter, objects: readonly PlacedObject[], frame: number): void {
  objects.filter((o) => o.kind === 'site').forEach((o) => drawSiteMark(p, o.x * TILE, o.y * TILE, frame))
}
