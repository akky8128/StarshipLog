import type { GameData, Outfit } from '../../data/schema'
import { shipmate, type PersonCard } from '../../engine/recall'
import type { LogEntry, RunState } from '../../engine/state'
import { animate } from './animate'
import { CABIN_H, CABIN_W, drawCabin } from './cabin'
import { createPainter, fitScale, hashOf } from './paint'
import { drawPortrait } from './people'
import { VIGNETTE_H, VIGNETTE_W, drawVignette } from './vignette'

/** 場面の上に出す絵の高さの上限（CSS ピクセル） */
const BANNER_MAX_H = 130

/** 船内の一枚絵（宇宙にいる間の場面で、文章の上に出す） */
export function cabinCanvas(run: RunState, data: GameData): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.className = 'scene-art'
  const crew = shipmate(run, data)
  const room = Math.min(window.innerWidth - 60, 640)
  const scale = Math.min(fitScale(room, CABIN_W), fitScale(BANNER_MAX_H, CABIN_H))
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', crew ? `${run.setup.shipName}の船内。隣の席に同乗者がいる。` : `${run.setup.shipName}の船内。隣の席は空いている。`)
  return animate(canvas, (frame) => drawCabin(createPainter(CABIN_W, CABIN_H, scale, canvas), crew, run.seed, frame, run.setup.outfit))
}

/** 回想の絵の高さの上限（CSS ピクセル） */
const RECALL_MAX_H = 150

/** 回想の「選んだこと」に添える、その時いた場所の絵 */
export function vignetteCanvas(entry: LogEntry, data: GameData, seed: number, outfit: Outfit = 'suit'): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.className = 'recall-art'
  const width = entry.place === 'space' ? CABIN_W : VIGNETTE_W
  const room = Math.min(window.innerWidth - 80, 520)
  const scale = Math.min(fitScale(room, width), fitScale(RECALL_MAX_H, VIGNETTE_H))
  const place = entry.area ? data.places[entry.area] : undefined
  const look = place?.look ?? null
  const where = place?.name ?? '宇宙'
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', `${where}の情景`)
  const salt = hashOf(entry.text) ^ seed
  return animate(canvas, (frame) => drawVignette(createPainter(width, VIGNETTE_H, scale, canvas), entry.place, look, salt, frame, outfit))
}

/** 回想の「出会った人々」に添える顔 */
export function portraitCanvas(card: PersonCard): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.className = 'recall-portrait'
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', `${card.name}の姿`)
  const p = createPainter(24, 24, fitScale(96, 24), canvas)
  drawPortrait(p, card.id, card.look, card.color)
  if (card.left) p.rect(0, 0, 24, 24, 'rgba(0,0,0,0.45)')
  return canvas
}
