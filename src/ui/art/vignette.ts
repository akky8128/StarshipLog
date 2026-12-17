import type { LogPlace } from '../../engine/state'
import { drawCabin } from './cabin'
import { noise, shade, type Painter } from './paint'
import { drawPlayer } from './people'
import { sphere, stars } from './sky'

export const VIGNETTE_W = 120
export const VIGNETTE_H = 56

export interface Look {
  readonly color: string
  readonly accent: string
}

const DEFAULT_LOOK: Look = { color: '#6b6b80', accent: '#e0e0ff' }

function planet(p: Painter, look: Look, seed: number, frame: number): void {
  stars(p, 0, 0, VIGNETTE_W, VIGNETTE_H, seed, frame)
  sphere(p, 88, 14, 10, look.accent, look.color)
  // 地平線と山の影
  for (let x = 0; x < VIGNETTE_W; x++) {
    const ridge = 36 + Math.round(Math.sin(x * 0.11 + seed) * 4 + noise(x, seed, 7) * 2)
    p.rect(x, ridge, 1, VIGNETTE_H - ridge, shade(look.color, 0.35))
    p.rect(x, 44, 1, VIGNETTE_H - 44, shade(look.color, 0.55))
  }
  p.rect(0, 44, VIGNETTE_W, 1, shade(look.color, 0.8))
  drawPlayer(p, 30, 33)
}

function station(p: Painter, look: Look, seed: number, frame: number): void {
  stars(p, 0, 0, VIGNETTE_W, VIGNETTE_H, seed, frame)
  const cx = 64
  const cy = 28
  for (let a = 0; a < 64; a++) {
    const t = (a / 64) * Math.PI * 2
    p.rect(cx + Math.round(Math.cos(t) * 22), cy + Math.round(Math.sin(t) * 9), 2, 2, shade(look.color, 1.1))
  }
  p.rect(cx - 24, cy - 1, 48, 3, shade(look.color, 0.8))
  p.rect(cx - 5, cy - 12, 10, 24, look.color)
  p.rect(cx - 5, cy - 12, 10, 1, shade(look.color, 1.4))
  for (let i = 0; i < 4; i++) p.put(cx - 3 + i * 2, cy - 6 + (i % 2) * 6, (i + frame) % 3 === 0 ? '#ffe070' : look.accent)
  p.rect(cx - 1, cy - 18, 2, 6, '#b8c4d6')
}

function wreck(p: Painter, look: Look, seed: number, frame: number): void {
  stars(p, 0, 0, VIGNETTE_W, VIGNETTE_H, seed, frame)
  const hull = shade(look.color, 0.85)
  const dark = shade(look.color, 0.45)
  const gapFrom = 54
  const gapTo = 64
  for (let x = 12; x < 108; x++) {
    if (x > gapFrom && x < gapTo) continue
    // 船首（右）は細くなる。折れ口はぎざぎざ
    const taper = x > 92 ? Math.floor((x - 92) * 0.6) : 0
    const jag = x >= gapFrom - 3 && x <= gapTo + 3 ? Math.floor(noise(x, seed, 13) * 5) : 0
    const top = 20 + taper + jag
    const bottom = 37 - taper - (x > gapFrom - 4 && x < gapTo + 4 ? Math.floor(noise(x, seed, 14) * 4) : 0)
    p.rect(x, top, 1, bottom - top, hull)
    p.put(x, top, shade(look.color, 1.35))
    p.rect(x, bottom - 2, 1, 2, dark)
    if (x % 5 === 0 && x < 92) p.put(x, 27, noise(x, seed, 15) < 0.25 && frame % 2 === 0 ? '#ffe070' : dark)
  }
  // 折れ口から突き出た骨組み
  ;[22, 26, 31].forEach((y, i) => p.rect(gapFrom - 1, y, 4 + i, 1, shade(look.color, 0.7)))
  ;[24, 29].forEach((y, i) => p.rect(gapTo - 2 - i, y, 3 + i, 1, shade(look.color, 0.7)))
  for (let i = 0; i < 14; i++) {
    const dx = Math.floor(noise(i, seed, 11) * 30) - 10
    const dy = Math.floor(noise(i, seed, 12) * 30) + 12
    p.put(gapFrom + 5 + dx, dy, shade(look.color, 0.6))
  }
  if (frame % 2 === 0) p.rect(gapTo, 31, 2, 1, '#f0a030')
}

function signal(p: Painter, seed: number, frame: number): void {
  stars(p, 0, 0, VIGNETTE_W, VIGNETTE_H, seed, frame)
  const cx = 72
  const cy = 26
  ;[6, 12, 18].forEach((r, i) => {
    const color = (i + frame) % 3 === 0 ? '#ff7af0' : '#7a3a8a'
    for (let a = 0; a < r * 4; a++) {
      const t = (a / (r * 4)) * Math.PI * 2
      if (a % 2 === 0) p.put(cx + Math.round(Math.cos(t) * r), cy + Math.round(Math.sin(t) * r * 0.7), color)
    }
  })
  p.rect(cx - 1, cy - 1, 3, 3, '#ffffff')
  // 自分の船
  p.rect(24, 34, 8, 3, '#e8ecf4')
  p.rect(22, 35, 2, 1, '#f0a030')
  p.rect(30, 33, 2, 1, '#60e0ff')
}

/** 回想の1枚に添える、その時いた場所の小さな絵 */
export function drawVignette(p: Painter, place: LogPlace | null, look: Look | null, seed: number, frame: number): void {
  const l = look ?? DEFAULT_LOOK
  if (place === 'planet') return planet(p, l, seed, frame)
  if (place === 'station') return station(p, l, seed, frame)
  if (place === 'wreck') return wreck(p, l, seed, frame)
  if (place === 'signal') return signal(p, seed, frame)
  if (place === 'space') {
    // 船内の絵（キャンバスは船内の幅で作る）
    drawCabin(p, null, seed, frame)
    return
  }
  stars(p, 0, 0, VIGNETTE_W, VIGNETTE_H, seed, frame)
}
