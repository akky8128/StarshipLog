import type { ChartPlace, ChartSystem } from '../../engine/chart'
import { animate } from './animate'
import { createPainter, fitScale, noise, pixelRatio, shade, type Painter } from './paint'
import { sphere, starBody } from './sky'

// 航海日誌と記録の図：星図（星系の並び）と、星系ごとの軌道図。

const STAR_W = 160
const STAR_H = 84
const ORBIT_W = 160
const ORBIT_H = 40
/** 図の高さの上限（CSS ピクセル） */
const MAX_STAR_H = 300
const MAX_ORBIT_H = 140
/** まだ訪れていない所の影の色 */
const SHADOW = '#2a3040'
/** この名の出来事を送ると、図をすぐに描き直す（隠れていた面を開いた時） */
export const REDRAW = 'chart-redraw'
const SHADOW_EDGE = '#3c4458'
const LABEL = '#c8d4ff'

interface Point {
  readonly x: number
  readonly y: number
}
const HERE = '#ffd84a'

function backdrop(p: Painter, w: number, h: number, seed: number): void {
  p.rect(0, 0, w, h, '#05070d')
  for (let i = 0; i < (w * h) / 60; i++) {
    const b = noise(i, seed, 3)
    p.put(Math.floor(noise(i, seed, 1) * w), Math.floor(noise(i, seed, 2) * h), b > 0.85 ? '#7080a0' : '#2a3248')
  }
}

/** キャンバスに文字を書く（ドット絵の上の名前） */
function label(p: Painter, text: string, x: number, y: number, color: string): void {
  const { ctx, px } = p
  if (!ctx) return
  const size = Math.max(4 * px, 11 * pixelRatio())
  ctx.font = `${size}px sans-serif`
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillText(text, x * px, y * px)
}

/** 図の端の余白（ドット）。下は名前を書く分だけ広く取る */
const MARGIN = { side: 18, top: 9, bottom: 16 }

/** 星系の座標（光年）を図のドットに写す。bounds の星系がすべて収まるように縮める */
function projector(bounds: readonly Point[]): (s: Point) => Point {
  const xs = bounds.map((s) => s.x)
  const ys = bounds.map((s) => s.y)
  const [minX, maxX, minY, maxY] = [Math.min(0, ...xs), Math.max(0, ...xs), Math.min(0, ...ys), Math.max(0, ...ys)]
  const roomX = STAR_W - MARGIN.side * 2
  const roomY = STAR_H - MARGIN.top - MARGIN.bottom
  const scale = Math.min(roomX / Math.max(maxX - minX, 1), roomY / Math.max(maxY - minY, 1))
  const left = MARGIN.side + (roomX - (maxX - minX) * scale) / 2
  const top = MARGIN.top + (roomY - (maxY - minY) * scale) / 2
  return (s) => ({ x: Math.round(left + (s.x - minX) * scale), y: Math.round(top + (s.y - minY) * scale) })
}

function systemDot(p: Painter, s: ChartSystem, x: number, y: number, frame: number): void {
  if (!s.known) {
    sphere(p, x, y, 3, SHADOW, SHADOW_EDGE)
    return
  }
  if (s.star === 'none') {
    // 恒星のない星系は、氷の星の小さな点
    sphere(p, x, y, 2, '#a8c8e8', '#e8f4ff')
    return
  }
  starBody(p, s.star, x, y, 3, frame)
}

/**
 * 星図：太陽系からの位置に星系を並べる。here は今いる星系。
 * bounds（すべての星系の位置）で縮尺を決め、載せる星系の数によらず同じ位置に描く。
 */
export function paintStarChart(p: Painter, systems: readonly ChartSystem[], bounds: readonly Point[], here: string | null, frame: number): void {
  backdrop(p, STAR_W, STAR_H, 11)
  const at = projector(bounds)
  const home = systems.find((s) => s.x === 0 && s.y === 0)
  const origin = home ? at(home) : null
  systems.forEach((s) => {
    const q = at(s)
    // 太陽系からの線（点線）
    if (origin && s !== home) {
      const steps = Math.max(Math.abs(q.x - origin.x), Math.abs(q.y - origin.y))
      for (let i = 2; i < steps - 2; i += 3) {
        p.put(Math.round(origin.x + ((q.x - origin.x) * i) / steps), Math.round(origin.y + ((q.y - origin.y) * i) / steps), '#28304a')
      }
    }
  })
  systems.forEach((s) => {
    const q = at(s)
    systemDot(p, s, q.x, q.y, frame)
    if (s.id === here) {
      for (let a = 0; a < 16; a++) {
        const t = (a / 16) * Math.PI * 2
        p.put(q.x + Math.round(Math.cos(t) * 7), q.y + Math.round(Math.sin(t) * 7), HERE)
      }
    }
    label(p, s.name ?? '？', q.x, q.y + 7, s.known ? LABEL : '#5a6480')
  })
}

function placeMark(p: Painter, place: ChartPlace, x: number, y: number, small: boolean): void {
  const base = place.known ? place.color : SHADOW
  const edge = place.known ? place.accent : SHADOW_EDGE
  if (place.kind === 'station') {
    p.rect(x - 3, y, 7, 1, base)
    p.rect(x, y - 3, 1, 7, base)
    p.rect(x - 1, y - 1, 3, 3, edge)
    return
  }
  if (place.kind === 'wreck') {
    p.rect(x - 3, y - 1, 5, 2, base)
    p.rect(x + 1, y - 2, 2, 1, edge)
    p.rect(x - 2, y + 1, 2, 1, shade(base, 0.6))
    return
  }
  sphere(p, x, y, small ? 2 : 4, base, edge)
}

/** 軌道図：左に恒星、右へ軌道の番目の順に場所を並べる */
export function paintOrbits(p: Painter, system: ChartSystem, frame: number): void {
  backdrop(p, ORBIT_W, ORBIT_H, system.x * 7 + system.y)
  const cy = ORBIT_H / 2
  // パルサーは小さいので、光の束ごと見えるように少し内側に置く
  const cx = system.known && system.star === 'pulsar' ? 6 : -6
  if (!system.known) sphere(p, cx, cy, 16, SHADOW, SHADOW_EDGE)
  else if (system.star !== 'none') starBody(p, system.star, cx, cy, system.star === 'pulsar' ? 9 : 16, frame)
  const first = 30
  const step = Math.min(30, (ORBIT_W - first - 12) / Math.max(1, system.orbits - 1))
  const seen = new Map<number, number>()
  system.places.forEach((place) => {
    const x0 = first + (place.rank - 1) * step
    const r = x0 - cx
    const nth = seen.get(place.rank) ?? 0
    seen.set(place.rank, nth + 1)
    // 軌道の弧
    if (nth === 0) {
      for (let y = 0; y < ORBIT_H; y += 2) {
        const dy = y - cy
        p.put(Math.round(cx + Math.sqrt(Math.max(0, r * r - dy * dy))), y, '#202840')
      }
    }
    // 同じ軌道の2つめは、そばの小さな衛星として描く
    const x = Math.round(x0 + (nth > 0 ? 7 : 0))
    const y = Math.round(cy + (nth > 0 ? -8 : 0))
    placeMark(p, place, x, y, nth > 0)
    if (nth === 0) label(p, String(place.rank), x, y + 6, place.known ? LABEL : '#5a6480')
  })
}

function chartCanvas(cls: string, aria: string, w: number, h: number, maxH: number, paint: (p: Painter, frame: number) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.className = `chart-canvas ${cls}`
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', aria)
  const draw = (frame: number): void => {
    // 隠れた面の中では幅が 0 なので、仮の幅で描いておく（面を開いた時に描き直す）
    const room = Math.min(canvas.parentElement?.clientWidth || 320, 640)
    paint(createPainter(w, h, Math.min(fitScale(room, w), fitScale(maxH, h)), canvas), frame)
  }
  canvas.addEventListener(REDRAW, () => draw(0))
  return animate(canvas, draw)
}

export function starChartCanvas(systems: readonly ChartSystem[], bounds: readonly Point[], here: string | null): HTMLCanvasElement {
  const names = systems.map((s) => s.name ?? '？').join('、')
  return chartCanvas('star-chart', `星図：${names}`, STAR_W, STAR_H, MAX_STAR_H, (p, f) => paintStarChart(p, systems, bounds, here, f))
}

export function orbitCanvas(system: ChartSystem): HTMLCanvasElement {
  const names = system.places.map((pl) => `${pl.rank}番目 ${pl.name ?? '？'}`).join('、')
  return chartCanvas('orbit-chart', `${system.name ?? '？'}の軌道図：${names}`, ORBIT_W, ORBIT_H, MAX_ORBIT_H, (p, f) => paintOrbits(p, system, f))
}
