import type { StarKind } from '../../data/schemaWorld'
import { noise, shade, type Painter } from './paint'

/** 星空を塗る */
export function stars(p: Painter, x: number, y: number, w: number, h: number, seed: number, frame = 0): void {
  p.rect(x, y, w, h, '#05070d')
  for (let i = 0; i < (w * h) / 40; i++) {
    const sx = Math.floor(noise(i, seed, 1) * w)
    const sy = Math.floor(noise(i, seed, 2) * h)
    const bright = noise(i, seed, 3)
    const twinkle = bright > 0.9 && (i + frame) % 4 === 0
    p.put(x + sx, y + sy, twinkle ? '#ffffff' : bright > 0.75 ? '#c8d4ff' : bright > 0.4 ? '#7080a0' : '#3a4258')
  }
}

/** 左上から光の当たる球（惑星） */
export function sphere(p: Painter, cx: number, cy: number, r: number, color: string, accent: string): void {
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      const d2 = x * x + y * y
      if (d2 > r * r) continue
      const z = Math.sqrt(r * r - d2) / r
      const light = (-x * 0.5 - y * 0.6) / r + z * 0.9
      const band = Math.sin(y * 0.8 + noise(x, y, 5)) > 0.6
      const level = light > 1 ? 1.25 : light > 0.6 ? 1 : light > 0.25 ? 0.7 : 0.45
      p.put(cx + x, cy + y, shade(band ? accent : color, level))
    }
  }
}

/** 恒星（跳躍の先・星図）。size は半径のドット数 */
export function starBody(p: Painter, kind: StarKind, x: number, y: number, size: number, frame: number): void {
  if (kind === 'none' || size <= 0) return
  if (kind === 'blackhole') {
    for (let a = 0; a < 40; a++) {
      const r = size + 3
      const th = (a / 40) * Math.PI * 2
      p.put(x + Math.round(Math.cos(th) * r * 1.6), y + Math.round(Math.sin(th) * r * 0.5), a % 2 === 0 ? '#ff9a40' : '#ffd080')
    }
    sphere(p, x, y, size, '#000000', '#000000')
    return
  }
  const color = kind === 'red' ? '#ff6a4a' : kind === 'pulsar' ? '#d8ecff' : '#ffe070'
  sphere(p, x, y, kind === 'pulsar' ? Math.max(1, Math.round(size / 3)) : size, color, shade(color, 1.2))
  if (kind === 'pulsar' && frame % 2 === 0) {
    p.rect(x - size * 3, y, size * 6, 1, '#d8ecff')
    p.rect(x, y - size * 2, 1, size * 4, '#d8ecff')
  }
}
