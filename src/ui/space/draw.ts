import type { GameData } from '../../data/schema'
import { createRng } from '../../engine/rng'
import { distance } from '../../engine/sector'
import { goalPois, hazardAt, nearbyPoi, speedOf, visiblePois } from '../../engine/space'
import type { Hazard, Poi, RunState } from '../../engine/state'
import { ART, WORLD_PER_ART, planetImage, spriteImage, starField, type Star } from './pixel'
import { SHIP, STATION, WRECK, rotatedPixels } from './sprites'

export interface DrawOptions {
  readonly time: number
  readonly thrust: -1 | 0 | 1
}

interface Frame {
  readonly ctx: CanvasRenderingContext2D
  readonly w: number
  readonly h: number
  readonly run: RunState
  readonly data: GameData
  readonly time: number
}

const TILE_W = 640
const TILE_H = 420
const PARALLAX = [0.08, 0.2, 0.45]
const STAR_COLORS = ['#3a4258', '#7080a0', '#c8d4ff']
const FONT = '12px "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif'

let stars: { seed: number; list: Star[] } | null = null

/** 宇宙の座標を画面のCSSピクセルへ（ドットの格子にそろえる） */
function toScreen(f: Frame, wx: number, wy: number): { x: number; y: number } {
  const ax = Math.round((wx - f.run.ship.x) / WORLD_PER_ART)
  const ay = Math.round((wy - f.run.ship.y) / WORLD_PER_ART)
  return { x: Math.floor(f.w / 2 / ART) * ART + ax * ART, y: Math.floor(f.h / 2 / ART) * ART + ay * ART }
}

function dot(f: Frame, x: number, y: number, color: string): void {
  f.ctx.fillStyle = color
  f.ctx.fillRect(x, y, ART, ART)
}

function drawStars(f: Frame): void {
  if (!stars || stars.seed !== f.run.seed) stars = { seed: f.run.seed, list: starField(f.run.seed, TILE_W, TILE_H) }
  const camX = f.run.ship.x / WORLD_PER_ART
  const camY = f.run.ship.y / WORLD_PER_ART
  const gw = Math.ceil(f.w / ART)
  const gh = Math.ceil(f.h / ART)
  stars.list.forEach((s) => {
    const p = PARALLAX[s.layer] ?? 0.1
    const sx = (((s.x - camX * p) % TILE_W) + TILE_W) % TILE_W
    const sy = (((s.y - camY * p) % TILE_H) + TILE_H) % TILE_H
    for (let ox = sx; ox < gw; ox += TILE_W) {
      for (let oy = sy; oy < gh; oy += TILE_H) {
        dot(f, Math.floor(ox) * ART, Math.floor(oy) * ART, s.bright ? '#ffffff' : (STAR_COLORS[s.layer] ?? '#888'))
      }
    }
  })
}

function rocks(h: Hazard): { x: number; y: number; big: boolean }[] {
  const rng = createRng(Math.round(h.x * 7 + h.y * 13))
  const count = Math.round((h.r * h.r) / 700)
  return Array.from({ length: count }, () => {
    const a = rng.next() * Math.PI * 2
    const d = Math.sqrt(rng.next()) * h.r
    return { x: h.x + Math.cos(a) * d, y: h.y + Math.sin(a) * d, big: rng.next() < 0.3 }
  })
}

const rockCache = new Map<string, { x: number; y: number; big: boolean }[]>()

function drawHazard(f: Frame, h: Hazard): void {
  const c = toScreen(f, h.x, h.y)
  const reach = h.r / WORLD_PER_ART * ART
  if (c.x + reach < 0 || c.x - reach > f.w || c.y + reach < 0 || c.y - reach > f.h) return
  const ring = h.kind === 'asteroid' ? '#5a2a24' : '#3a2a6a'
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2
    const p = toScreen(f, h.x + Math.cos(a) * h.r, h.y + Math.sin(a) * h.r)
    dot(f, p.x, p.y, ring)
  }
  if (h.kind === 'asteroid') {
    const key = `${h.x},${h.y}`
    const list = rockCache.get(key) ?? rocks(h)
    rockCache.set(key, list)
    list.forEach((r) => {
      const p = toScreen(f, r.x, r.y)
      dot(f, p.x, p.y, '#8a7a6a')
      if (r.big) {
        dot(f, p.x + ART, p.y, '#5a4e44')
        dot(f, p.x, p.y + ART, '#5a4e44')
      }
    })
    return
  }
  const rng = createRng(Math.floor(f.time * 8) + Math.round(h.x))
  for (let i = 0; i < 50; i++) {
    const a = rng.next() * Math.PI * 2
    const d = Math.sqrt(rng.next()) * h.r
    const p = toScreen(f, h.x + Math.cos(a) * d, h.y + Math.sin(a) * d)
    dot(f, p.x, p.y, rng.next() < 0.5 ? '#a070e0' : '#4060c0')
  }
}

function drawPoi(f: Frame, poi: Poi, goal: boolean): void {
  const c = toScreen(f, poi.x, poi.y)
  const area = poi.area ? f.data.areas[poi.area] : undefined
  let half = 0
  if (poi.kind === 'planet' && area) {
    const radius = Math.round(poi.r / WORLD_PER_ART / 1.3)
    const img = planetImage(poi.id, radius, area.look.color, area.look.accent)
    half = radius * ART
    f.ctx.drawImage(img, c.x - half, c.y - half)
  } else if (poi.kind === 'station' || poi.kind === 'wreck') {
    const img = spriteImage(poi.kind, poi.kind === 'station' ? STATION : WRECK)
    half = 5 * ART
    f.ctx.drawImage(img, c.x - half, c.y - half)
  } else {
    const pulse = Math.floor(f.time * 3) % 3
    dot(f, c.x, c.y, goal ? '#ffe070' : '#60e0ff')
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      dot(f, c.x + Math.round(Math.cos(a) * (2 + pulse)) * ART, c.y + Math.round(Math.sin(a) * (2 + pulse)) * ART, '#2a7090')
    }
    half = 5 * ART
  }
  f.ctx.font = FONT
  f.ctx.textAlign = 'center'
  f.ctx.fillStyle = goal ? '#ffe070' : '#b8c4d6'
  f.ctx.fillText(poi.name, c.x, c.y + half + 16)
  if (goal) {
    const bob = Math.round(Math.sin(f.time * 4) * 2) * ART
    f.ctx.fillText('！', c.x, c.y - half - 8 + bob)
  }
}

/** 星域の端（ここから先へは進めない）を点線で描く */
function drawBounds(f: Frame): void {
  const { width, height } = f.run.setup.sector
  const step = 12
  const edge = (x0: number, y0: number, x1: number, y1: number): void => {
    const len = Math.hypot(x1 - x0, y1 - y0)
    for (let d = 0; d <= len; d += step) {
      const p = toScreen(f, x0 + ((x1 - x0) * d) / len, y0 + ((y1 - y0) * d) / len)
      if (p.x < -ART || p.x > f.w || p.y < -ART || p.y > f.h) continue
      dot(f, p.x, p.y, '#3a4a6a')
    }
  }
  edge(0, 0, width, 0)
  edge(0, height, width, height)
  edge(0, 0, 0, height)
  edge(width, 0, width, height)
}

function drawShip(f: Frame, thrust: -1 | 0 | 1): void {
  const c = toScreen(f, f.run.ship.x, f.run.ship.y)
  const angle = f.run.ship.angle
  rotatedPixels(SHIP, angle).forEach((p) => dot(f, c.x + p.dx * ART, c.y + p.dy * ART, p.color))
  if (thrust === 0 || f.run.stats.fuel <= 0) return
  const back = thrust === 1 ? -1 : 1
  const flicker = Math.floor(f.time * 20) % 2
  ;[6, 7, 8 + flicker].forEach((d, i) => {
    const x = Math.round(Math.cos(angle) * d * back)
    const y = Math.round(Math.sin(angle) * d * back)
    dot(f, c.x + x * ART, c.y + y * ART, i === 0 ? '#ffe070' : '#f0a030')
  })
}

function drawEdgeMarker(f: Frame, poi: Poi, goal: boolean): void {
  const c = toScreen(f, poi.x, poi.y)
  if (c.x >= 0 && c.x <= f.w && c.y >= 0 && c.y <= f.h) return
  const cx = f.w / 2
  const cy = f.h / 2
  const dx = c.x - cx
  const dy = c.y - cy
  const scale = Math.min((cx - 18) / Math.abs(dx || 1), (cy - 18) / Math.abs(dy || 1))
  const x = cx + dx * scale
  const y = cy + dy * scale
  f.ctx.fillStyle = goal ? '#ffe070' : '#6f7d92'
  f.ctx.beginPath()
  const a = Math.atan2(dy, dx)
  f.ctx.moveTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8)
  f.ctx.lineTo(x + Math.cos(a + 2.5) * 6, y + Math.sin(a + 2.5) * 6)
  f.ctx.lineTo(x + Math.cos(a - 2.5) * 6, y + Math.sin(a - 2.5) * 6)
  f.ctx.fill()
  if (!goal) return
  f.ctx.font = FONT
  f.ctx.textAlign = x > cx ? 'right' : 'left'
  f.ctx.fillText(poi.name, x + (x > cx ? -12 : 12), y + 4)
}

function drawMinimap(f: Frame, pois: readonly Poi[], goals: Set<string>): void {
  const { sector } = f.run.setup
  const mw = Math.min(150, f.w * 0.3)
  const mh = (mw * sector.height) / sector.width
  const ox = f.w - mw - 8
  const oy = 8
  const s = mw / sector.width
  f.ctx.fillStyle = 'rgba(10,14,24,0.8)'
  f.ctx.fillRect(ox, oy, mw, mh)
  f.ctx.strokeStyle = '#3a4252'
  f.ctx.strokeRect(ox + 0.5, oy + 0.5, mw - 1, mh - 1)
  sector.hazards.forEach((h) => {
    f.ctx.fillStyle = h.kind === 'asteroid' ? 'rgba(140,70,50,0.35)' : 'rgba(110,80,200,0.35)'
    f.ctx.beginPath()
    f.ctx.arc(ox + h.x * s, oy + h.y * s, h.r * s, 0, Math.PI * 2)
    f.ctx.fill()
  })
  pois.forEach((p) => {
    f.ctx.fillStyle = goals.has(p.id) ? '#ffe070' : p.kind === 'signal' ? '#60e0ff' : '#b8c4d6'
    const size = p.kind === 'planet' ? 4 : 3
    f.ctx.fillRect(ox + p.x * s - size / 2, oy + p.y * s - size / 2, size, size)
  })
  f.ctx.fillStyle = '#ffffff'
  f.ctx.fillRect(ox + f.run.ship.x * s - 1.5, oy + f.run.ship.y * s - 1.5, 3, 3)
}

function drawHud(f: Frame): void {
  const { run, data } = f
  f.ctx.font = FONT
  f.ctx.textAlign = 'left'
  f.ctx.fillStyle = '#b8c4d6'
  f.ctx.fillText(`速度 ${Math.round(speedOf(run.ship))}`, 10, f.h - 12)
  const hazard = hazardAt(run)
  const warn = hazard?.kind === 'asteroid' ? '小惑星帯！ 船体が削られている' : hazard?.kind === 'storm' ? '嵐の中！ 燃料が漏れている' : null
  const sector = run.setup.sector
  const atEdge = run.ship.x <= 0 || run.ship.y <= 0 || run.ship.x >= sector.width || run.ship.y >= sector.height
  const lines = [warn, run.stats.fuel <= 0 ? '燃料がない！' : null, atEdge ? '星域の端だ。この先へは進めない' : null].filter(
    (l): l is string => l !== null,
  )
  f.ctx.fillStyle = '#ff7060'
  lines.forEach((l, i) => f.ctx.fillText(l, 10, 20 + i * 16))
  const near = nearbyPoi(run, data)
  if (!near) return
  const label = near.kind === 'signal' ? `Enter：${near.name}を調べる` : `Enter：${near.name}に降りる`
  f.ctx.textAlign = 'center'
  f.ctx.fillStyle = 'rgba(10,14,24,0.85)'
  const width = f.ctx.measureText(label).width + 24
  f.ctx.fillRect(f.w / 2 - width / 2, f.h - 46, width, 24)
  f.ctx.fillStyle = '#ffe070'
  f.ctx.fillText(label, f.w / 2, f.h - 29)
}

/** 宇宙の画面を1コマ描く */
export function drawSpace(canvas: HTMLCanvasElement, run: RunState, data: GameData, opt: DrawOptions): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = window.devicePixelRatio || 1
  const w = canvas.clientWidth
  const h = canvas.clientHeight
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#05060c'
  ctx.fillRect(0, 0, w, h)
  const f: Frame = { ctx, w, h, run, data, time: opt.time }
  const goals = goalPois(run, data)
  const sensor = data.world.flight.sensor
  const shown = visiblePois(run, data).filter((p) => p.kind !== 'signal' || goals.has(p.id) || distance(p, run.ship) <= sensor)
  drawStars(f)
  drawBounds(f)
  run.setup.sector.hazards.forEach((hz) => drawHazard(f, hz))
  shown.forEach((p) => drawPoi(f, p, goals.has(p.id)))
  drawShip(f, opt.thrust)
  shown.filter((p) => p.kind !== 'signal' || goals.has(p.id)).forEach((p) => drawEdgeMarker(f, p, goals.has(p.id)))
  drawMinimap(f, shown, goals)
  drawHud(f)
}
