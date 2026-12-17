import type { Cell } from '../../engine/path'
import { TILE } from './tiles'

/** 地図を置ける広さ（CSS ピクセル）と、スマホの縦画面か、全体表示を望んでいるか */
export interface ViewRoom {
  readonly width: number
  readonly height: number
  readonly compact: boolean
  readonly wantWhole: boolean
}

export interface ViewChoice {
  /** whole：地図全体、zoom：主人公の周りを拡大 */
  readonly mode: 'whole' | 'zoom'
  /** 1ドットの大きさ（CSS ピクセル。画面の画素の整数倍） */
  readonly scale: number
  /** 1マスの大きさ（CSS ピクセル） */
  readonly tile: number
  /** 拡大と全体を切り替えられるか（全体だとマスが小さくなりすぎる地図だけ） */
  readonly canToggle: boolean
}

/** スマホで地図全体を出してよい、1マスの最小の大きさ（CSS ピクセル） */
const MIN_WHOLE_TILE = 20
/** 拡大表示の1マスの大きさのめやす（CSS ピクセル） */
const ZOOM_TILE = 24

/** 置ける幅から、1ドットを何ピクセルで描くか（画面の画素の整数倍でくっきり描く） */
function fit(room: number, dots: number, dpr: number): number {
  return Math.max(1, Math.floor((room * dpr) / dots)) / dpr
}

/** 地図をどう見せるか。広い画面では全体、スマホでマスが小さくなりすぎる地図は拡大（全体表示も選べる） */
export function chooseView(room: ViewRoom, columns: number, rows: number, dpr = 1): ViewChoice {
  if (!room.compact) {
    const scale = fit(room.width, columns * TILE, dpr)
    return { mode: 'whole', scale, tile: scale * TILE, canToggle: false }
  }
  const wholeScale = Math.min(fit(room.width, columns * TILE, dpr), fit(room.height, rows * TILE, dpr))
  const canToggle = wholeScale * TILE < MIN_WHOLE_TILE
  if (!canToggle || room.wantWhole) return { mode: 'whole', scale: wholeScale, tile: wholeScale * TILE, canToggle }
  const scale = Math.max(1, Math.round((ZOOM_TILE / TILE) * dpr)) / dpr
  return { mode: 'zoom', scale, tile: scale * TILE, canToggle }
}

/** 地図の中で見せる範囲（マス） */
export interface ViewWindow {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

/** 主人公を真ん中にした、見せる範囲。地図の端でははみ出さないようにずらす */
export function cameraWindow(columns: number, rows: number, viewColumns: number, viewRows: number, at: Cell): ViewWindow {
  const w = Math.min(columns, viewColumns)
  const h = Math.min(rows, viewRows)
  return {
    x: clamp(at.x - Math.floor(w / 2), 0, columns - w),
    y: clamp(at.y - Math.floor(h / 2), 0, rows - h),
    w,
    h,
  }
}

export interface EdgeMarker {
  /** 見せる範囲の中での位置（マス） */
  readonly x: number
  readonly y: number
  readonly dir: 'up' | 'down' | 'left' | 'right'
}

/** 範囲の外にある場所へ向かう印。範囲の中なら null。はみ出しの大きい向きを示す */
export function edgeMarker(target: Cell, view: ViewWindow): EdgeMarker | null {
  const out = {
    left: view.x - target.x,
    right: target.x - (view.x + view.w - 1),
    up: view.y - target.y,
    down: target.y - (view.y + view.h - 1),
  }
  const [dir, distance] = (Object.entries(out) as [EdgeMarker['dir'], number][]).sort((a, b) => b[1] - a[1])[0] as [EdgeMarker['dir'], number]
  if (distance <= 0) return null
  return { x: clamp(target.x - view.x, 0, view.w - 1), y: clamp(target.y - view.y, 0, view.h - 1), dir }
}
