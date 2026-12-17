import type { GameData } from '../../data/schema'
import { visibleObjects } from '../../engine/map'
import type { RunState } from '../../engine/state'
import { animate } from './animate'
import { drawObject } from './objects'
import { createPainter, fitScale } from './paint'
import { drawPlayer } from './people'
import { themeOf } from './themes'
import { TILE, drawTile } from './tiles'

/** 地図の幅の上限（CSS ピクセル） */
const MAX_WIDTH = 680

/** 地上の地図をドット絵で描いたキャンバスを作る */
export function groundCanvas(run: RunState, data: GameData): HTMLCanvasElement {
  const area = data.areas[run.area]
  const canvas = document.createElement('canvas')
  canvas.className = 'ground-canvas'
  if (!area) return canvas
  const columns = area.rows[0]?.length ?? 0
  const theme = themeOf(area.theme)
  const objects = visibleObjects(run, data)
  const room = Math.min(window.innerWidth - 40, MAX_WIDTH)
  const scale = fitScale(room, columns * TILE)
  const draw = (f: number): void => {
    const p = createPainter(columns * TILE, area.rows.length * TILE, scale, canvas)
    area.rows.forEach((row, y) => [...row].forEach((_, x) => drawTile(p, area, x, y, theme, f)))
    objects.forEach((o) => drawObject(p, o, f))
    drawPlayer(p, run.x * TILE, run.y * TILE)
  }
  const sites = objects.filter((o) => o.kind === 'site').map((o) => `${o.label ?? ''}（${o.glyph}）`)
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', `${area.name}の地図。${sites.length > 0 ? `物語の場所：${sites.join('、')}` : ''}`)
  return animate(canvas, draw)
}
