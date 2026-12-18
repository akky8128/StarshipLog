import type { GameData } from '../../data/schema'
import { currentArea, type Area } from '../../engine/area'
import { visibleObjects, type PlacedObject } from '../../engine/map'
import type { Cell } from '../../engine/path'
import type { Dir, RunState } from '../../engine/state'
import { isCompact } from '../device'
import { animate } from './animate'
import { cameraWindow, chooseView, edgeMarker, type EdgeMarker, type ViewChoice, type ViewWindow } from './camera'
import type { Step } from './figures'
import { drawObject, drawSiteMarks } from './objects'
import { createPainter, pixelRatio, type Painter } from './paint'
import { drawPlayer } from './people'
import { themeOf } from './themes'
import { TILE, drawTile } from './tiles'

/** 地図の幅の上限（CSS ピクセル） */
const MAX_WIDTH = 680

export interface GroundOptions {
  /** スマホで地図全体を見たいか（拡大表示との切り替え） */
  readonly wantWhole: boolean
  /** 主人公の向き（最後に動いた向き） */
  readonly facing?: Dir
  /** 地図のマスをタップした */
  onTap?(cell: Cell): void
  /** 見せ方が決まった（切り替えボタンを出すかどうかに使う） */
  onChoice?(choice: ViewChoice): void
}

/** 地図を置ける広さ。スマホでは地図の窓の大きさ、広い画面では横幅だけで決める */
function roomFor(canvas: HTMLCanvasElement, wantWhole: boolean): Parameters<typeof chooseView>[0] {
  const compact = isCompact()
  const box = canvas.parentElement
  if (compact && box && box.clientWidth > 0) {
    return { width: box.clientWidth - 12, height: box.clientHeight - 12, compact, wantWhole }
  }
  return { width: Math.min(window.innerWidth - 40, MAX_WIDTH), height: Number.POSITIVE_INFINITY, compact, wantWhole }
}

/** 範囲の外の物語の場所へ向かう、光る三角の印 */
function drawMarker(p: Painter, m: EdgeMarker, frame: number): void {
  const color = frame % 2 === 0 ? '#ff7af0' : '#c070ff'
  const cx = m.x * TILE + TILE / 2
  const cy = m.y * TILE + TILE / 2
  for (let i = 0; i < 4; i++) {
    const len = 7 - i * 2
    if (m.dir === 'left' || m.dir === 'right') {
      const x = m.dir === 'right' ? cx + 2 + i : cx - 3 - i
      p.rect(x, cy - Math.floor(len / 2), 1, len, color)
    } else {
      const y = m.dir === 'down' ? cy + 2 + i : cy - 3 - i
      p.rect(cx - Math.floor(len / 2), y, len, 1, color)
    }
  }
}

/** スマホで地図全体を出すときは、ドットの整数倍に縛らず、置き場所いっぱいに広げる（少しでも大きく見せる） */
function stretchToFit(canvas: HTMLCanvasElement, width: number, height: number, room: { width: number; height: number }): void {
  const k = Math.max(1, Math.min(room.width / width, room.height / height))
  canvas.style.width = `${Math.floor(width * k)}px`
  canvas.style.height = `${Math.floor(height * k)}px`
}

interface Frame {
  readonly view: ViewWindow
  readonly choice: ViewChoice
}

function paint(canvas: HTMLCanvasElement, run: RunState, area: Area, objects: readonly PlacedObject[], opt: GroundOptions, f: number): Frame | null {
  const columns = area.rows[0]?.length ?? 0
  const rows = area.rows.length
  const room = roomFor(canvas, opt.wantWhole)
  const choice = chooseView(room, columns, rows, pixelRatio())
  const fits = (length: number): number => Math.max(1, Math.floor(length / choice.tile))
  const view = choice.mode === 'zoom' ? cameraWindow(columns, rows, fits(room.width), fits(room.height), run) : { x: 0, y: 0, w: columns, h: rows }
  const p = createPainter(view.w * TILE, view.h * TILE, choice.scale, canvas)
  if (room.compact && choice.mode === 'whole') stretchToFit(canvas, view.w * TILE * choice.scale, view.h * TILE * choice.scale, room)
  p.ctx?.translate(-view.x * TILE * p.px, -view.y * TILE * p.px)
  const theme = themeOf(area.theme)
  for (let y = view.y; y < view.y + view.h; y++) for (let x = view.x; x < view.x + view.w; x++) drawTile(p, area, x, y, theme, f)
  objects.forEach((o) => drawObject(p, o, f, run))
  // 歩くたびに足が入れ替わり、立ち止まっている間はその場で足踏みする
  drawPlayer(p, run.x * TILE, run.y * TILE, run.setup.outfit, opt.facing ?? 'down', ((run.steps + f) % 2) as Step)
  drawSiteMarks(p, objects, f)
  p.ctx?.setTransform(1, 0, 0, 1, 0, 0)
  objects.filter((o) => o.kind === 'site').forEach((o) => {
    const marker = edgeMarker(o, view)
    if (marker) drawMarker(p, marker, f)
  })
  return { view, choice }
}

/** 地上の地図をドット絵で描いたキャンバスを作る。スマホでは主人公の周りを拡大し、タップした所へ歩ける */
export function groundCanvas(run: RunState, data: GameData, opt: GroundOptions = { wantWhole: false }): HTMLCanvasElement {
  const area = currentArea(run, data)
  const canvas = document.createElement('canvas')
  canvas.className = 'ground-canvas'
  if (!area) return canvas
  const objects = visibleObjects(run, data)
  let last: Frame | null = null
  let reported = ''
  const draw = (f: number): void => {
    // スマホでは置き場所の大きさで映す範囲を決めるので、画面に置かれるまで描かない
    if (!canvas.parentElement && isCompact()) return
    last = paint(canvas, run, area, objects, opt, f)
    const key = last ? `${last.choice.mode}${last.choice.canToggle}` : ''
    if (last && key !== reported) {
      reported = key
      opt.onChoice?.(last.choice)
    }
  }
  canvas.addEventListener('click', (event) => {
    if (!last || !opt.onTap) return
    const rect = canvas.getBoundingClientRect()
    const tile = rect.width / last.view.w
    opt.onTap({ x: last.view.x + Math.floor((event.clientX - rect.left) / tile), y: last.view.y + Math.floor((event.clientY - rect.top) / tile) })
  })
  const sites = objects.filter((o) => o.kind === 'site').map((o) => o.label ?? '')
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', `${area.name}の地図。${sites.length > 0 ? `物語の場所：${sites.join('、')}` : ''}`)
  return animate(canvas, draw)
}
