import { createRng } from '../../engine/rng'
import { PALETTE, type Sprite } from './sprites'

/** 1ドットを何CSSピクセルで描くか */
export const ART = 3
/** 1ドットが宇宙の何単位にあたるか */
export const WORLD_PER_ART = 4

/** ドット単位で塗れる小さな画用紙を作り、描いたものを画像として返す */
function paper(size: number, paint: (dot: (x: number, y: number, color: string) => void) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = size * ART
  canvas.height = size * ART
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  paint((x, y, color) => {
    ctx.fillStyle = color
    ctx.fillRect(x * ART, y * ART, ART, ART)
  })
  return canvas
}

const cache = new Map<string, HTMLCanvasElement>()

function cached(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
  const hit = cache.get(key)
  if (hit) return hit
  const made = make()
  cache.set(key, made)
  return made
}

function shade(hex: string, amount: number): string {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16)
  const ch = (shift: number) => Math.max(0, Math.min(255, Math.round(((n >> shift) & 255) * amount)))
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`
}

/** 惑星のドット絵（左上から光が当たる球。模様を少し散らす） */
export function planetImage(id: string, radius: number, color: string, accent: string): HTMLCanvasElement {
  return cached(`planet:${id}:${radius}`, () => {
    const size = radius * 2 + 1
    const rng = createRng(id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7))
    return paper(size, (dot) => {
      for (let y = -radius; y <= radius; y++) {
        for (let x = -radius; x <= radius; x++) {
          const d2 = x * x + y * y
          if (d2 > radius * radius) continue
          const z = Math.sqrt(radius * radius - d2) / radius
          const light = (-x * 0.5 - y * 0.6 + z * 0.8) / radius + z * 0.6
          const band = Math.sin((y + rng.next() * 2) * 0.7) > 0.55
          const base = band ? accent : color
          const level = light > 0.9 ? 1.25 : light > 0.55 ? 1 : light > 0.25 ? 0.7 : 0.45
          dot(x + radius, y + radius, shade(base, level))
        }
      }
    })
  })
}

export function spriteImage(key: string, sprite: Sprite): HTMLCanvasElement {
  return cached(`sprite:${key}`, () =>
    paper(sprite.length, (dot) => {
      sprite.forEach((row, y) =>
        [...row].forEach((ch, x) => {
          const color = PALETTE[ch]
          if (color) dot(x, y, color)
        }),
      )
    }),
  )
}

export interface Star {
  readonly x: number
  readonly y: number
  readonly layer: number
  readonly bright: boolean
}

/** 背景の星。周ごとに同じ並びになる。 */
export function starField(seed: number, width: number, height: number): Star[] {
  const rng = createRng(seed ^ 0x5eed)
  return Array.from({ length: 140 }, () => ({
    x: rng.int(0, width - 1),
    y: rng.int(0, height - 1),
    layer: rng.int(0, 2),
    bright: rng.next() < 0.15,
  }))
}
