import type { Shot, ShotPlace } from '../cinema'
import { noise, shade, stamp, type Painter } from './paint'
import { sphere, starBody } from './sky'

// 離陸・移動・跳躍・着陸の演出を描く。t は 0（始まり）から 1（終わり）。

export const CINEMA_W = 160
export const CINEMA_H = 90

const HULL = { w: '#e8ecf4', c: '#60e0ff', g: '#6f7d92' }

/** 機首を上に向けた船（10×11） */
const SHIP_UP = ['....ww....', '...wccw...', '...wccw...', '..wwwwww..', '..wwggww..', '.wwwwwwww.', '.wwwwwwww.', 'gwwwwwwwwg', 'gw.wwww.wg', 'g..wwww..g', '...gggg...']

/** 機首を右に向けた船（16×8） */
const SHIP_SIDE = ['....gggg........', '..wwwwwwwww.....', '.wwwwwwwwccww...', 'gwwwwwwwwwwwwww.', 'gwwwwwwwwwwwwwww', '.wwwwwwwwwwwww..', '..wwwwwwwww.....', '....gggg........']

const easeIn = (t: number): number => t * t
const easeOut = (t: number): number => 1 - (1 - t) * (1 - t)
const easeInOut = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t))
const clamp = (t: number): number => Math.max(0, Math.min(1, t))

function starfield(p: Painter, seed: number, drift: number): void {
  p.rect(0, 0, CINEMA_W, CINEMA_H, '#05070d')
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(noise(i, seed, 1) * CINEMA_W - drift * (0.5 + noise(i, seed, 4))) % CINEMA_W
    const y = Math.floor(noise(i, seed, 2) * CINEMA_H)
    const b = noise(i, seed, 3)
    p.put((x + CINEMA_W) % CINEMA_W, y, b > 0.8 ? '#ffffff' : b > 0.5 ? '#a8b4d8' : '#4a5270')
  }
}

/** 下向きの噴射。長さは揺らぐ */
function flameDown(p: Painter, x: number, y: number, power: number, flicker: number): void {
  if (power <= 0) return
  const len = Math.round(power * (6 + (flicker % 3)))
  p.rect(x + 3, y, 4, len, '#f0a030')
  p.rect(x + 4, y, 2, len + 2, '#ffe070')
}

function flameBack(p: Painter, x: number, y: number, power: number, flicker: number): void {
  if (power <= 0) return
  const len = Math.round(power * (5 + (flicker % 3)))
  p.rect(x - len, y + 3, len, 2, '#f0a030')
  p.rect(x - len + 2, y + 3, Math.max(0, len - 2), 1, '#ffe070')
}

/** 降り立つ場所の地面（惑星は地表、ステーションは発着場、残骸は船体） */
function ground(p: Painter, place: ShotPlace, top: number, seed: number): void {
  if (top >= CINEMA_H) return
  if (place.kind === 'station') {
    p.rect(0, top, CINEMA_W, CINEMA_H - top, '#4a5260')
    p.rect(0, top, CINEMA_W, 1, '#8a96a8')
    for (let x = 4; x < CINEMA_W; x += 14) p.rect(x, top + 4, 8, 1, '#ffd84a')
    for (let x = 10; x < CINEMA_W; x += 28) p.put(x, top + 1, place.accent)
    return
  }
  if (place.kind === 'wreck') {
    p.rect(0, top, CINEMA_W, CINEMA_H - top, '#3a3440')
    for (let x = 0; x < CINEMA_W; x += 12) p.rect(x, top, 1, CINEMA_H - top, '#2a2430')
    for (let x = 6; x < CINEMA_W; x += 24) p.rect(x, top + 3, 4, 2, '#7a4a30')
    p.rect(0, top, CINEMA_W, 1, '#5a5460')
    return
  }
  for (let x = 0; x < CINEMA_W; x++) {
    const bump = Math.round(noise(x >> 2, seed, 9) * 3)
    p.rect(x, top - bump, 1, CINEMA_H - top + bump, shade(place.color, 0.55))
    if (noise(x, seed, 8) > 0.85) p.put(x, top - bump + 2, place.accent)
  }
  p.rect(0, top + 3, CINEMA_W, CINEMA_H - top, shade(place.color, 0.4))
}

/** 着いた時・飛び立つ時に舞う砂ぼこり */
function dust(p: Painter, x: number, y: number, spread: number, color: string): void {
  for (let i = 0; i < 6; i++) {
    const dx = Math.round(spread * (i - 2.5) * 1.6)
    p.rect(x + dx, y - (i % 2), 2, 2, shade(color, 1.2))
  }
}

const SHIP_X = CINEMA_W / 2 - 5
const GROUND_Y = 72

function takeoff(p: Painter, s: Shot, t: number, frame: number): void {
  const lift = t < 0.2 ? 0 : easeIn((t - 0.2) / 0.8)
  starfield(p, s.seed, 0)
  const groundTop = GROUND_Y + Math.round(lift * 40)
  ground(p, s.from, groundTop, s.seed)
  const shake = t < 0.2 ? frame % 2 : 0
  const y = groundTop - 11 - Math.round(lift * 110)
  flameDown(p, SHIP_X + shake, y + 11, Math.min(1, t * 6), frame)
  stamp(p, SHIP_X + shake, y, SHIP_UP, HULL)
  if (t < 0.4) dust(p, SHIP_X + 5, groundTop - 1, t * 10, s.from.color)
}

function landing(p: Painter, s: Shot, t: number, frame: number): void {
  const down = easeOut(clamp(t / 0.8))
  starfield(p, s.seed, 0)
  const groundTop = GROUND_Y + Math.round((1 - down) * 40)
  ground(p, s.to, groundTop, s.seed)
  const y = Math.round(-14 + down * (groundTop - 11 + 14))
  if (t < 0.85) flameDown(p, SHIP_X, y + 11, 0.6 + (1 - down) * 0.4, frame)
  stamp(p, SHIP_X, y, SHIP_UP, HULL)
  if (t > 0.65 && t < 0.95) dust(p, SHIP_X + 5, groundTop - 1, (t - 0.65) * 12, s.to.color)
}

/** 二次ベジェ曲線の上の点 */
function along(t: number): { x: number; y: number } {
  const a = { x: 38, y: 50 }
  const c = { x: 80, y: 14 }
  const b = { x: 120, y: 50 }
  const u = 1 - t
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y }
}

function hop(p: Painter, s: Shot, t: number, frame: number): void {
  starfield(p, s.seed, t * 12)
  sphere(p, 22, 52, 14, s.from.color, s.from.accent)
  sphere(p, 138, 52, 11, s.to.color, s.to.accent)
  for (let i = 0; i <= 24; i += 2) {
    const q = along(i / 24)
    p.put(Math.round(q.x), Math.round(q.y), '#5a6a8a')
  }
  const at = along(easeInOut(t))
  for (let i = 1; i <= 4; i++) {
    const q = along(Math.max(0, easeInOut(t) - i * 0.025))
    p.put(Math.round(q.x), Math.round(q.y), shade('#ffe070', 1 - i * 0.2))
  }
  flameBack(p, Math.round(at.x) - 8, Math.round(at.y) - 4, 1, frame)
  stamp(p, Math.round(at.x) - 8, Math.round(at.y) - 4, SHIP_SIDE, HULL)
}

function jump(p: Painter, s: Shot, t: number, frame: number): void {
  const warp = clamp((t - 0.25) / 0.45)
  if (t < 0.7) {
    starfield(p, s.seed, t * 30)
    if (warp > 0) {
      for (let i = 0; i < 60; i++) {
        const y = Math.floor(noise(i, s.seed, 6) * CINEMA_H)
        const x = Math.floor(noise(i, s.seed, 7) * CINEMA_W)
        const len = Math.round(2 + warp * warp * 60)
        p.rect(x - len, y, len, 1, shade('#a8c8ff', 0.6 + warp * 0.6))
      }
    }
  } else {
    starfield(p, s.seed + 7, (t - 0.7) * 8)
    starBody(p, s.to.star, 128, 30, Math.round(easeOut(clamp((t - 0.72) / 0.28)) * 9), frame)
  }
  const shake = warp > 0 && t < 0.7 ? frame % 2 : 0
  const x = 50 + Math.round(easeInOut(clamp((t - 0.7) / 0.3)) * 10)
  flameBack(p, x, 41 + shake, t < 0.7 ? 0.5 + warp : 0.6, frame)
  stamp(p, x, 41 + shake, SHIP_SIDE, HULL)
  // 跳躍の瞬間の白い光
  if (t >= 0.66 && t < 0.8) {
    const a = 1 - Math.abs(t - 0.7) / 0.1
    p.rect(0, 0, CINEMA_W, CINEMA_H, `rgba(255,255,255,${Math.max(0, Math.min(1, a)).toFixed(2)})`)
  }
}

/** 演出の1コマを描く */
export function drawShot(p: Painter, s: Shot, t: number, frame: number): void {
  const at = clamp(t)
  if (s.kind === 'takeoff') return takeoff(p, s, at, frame)
  if (s.kind === 'landing') return landing(p, s, at, frame)
  if (s.kind === 'hop') return hop(p, s, at, frame)
  return jump(p, s, at, frame)
}
