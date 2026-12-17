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
