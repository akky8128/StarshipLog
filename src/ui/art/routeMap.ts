import type { GameData } from '../../data/schema'
import { layerCount, nextNodes } from '../../engine/route'
import type { RouteNode, RunState } from '../../engine/state'
import { animate } from './animate'
import { createPainter, fitScale, hashOf, noise, shade, stamp, type Painter } from './paint'

/** 航路図の大きさ（ドット） */
export const ROUTE_W = 160
export const ROUTE_H = 64
const MARGIN_X = 12
const ROW_GAP = 18
const PLANET_R = 4
/** 航路図の高さの上限（CSS ピクセル） */
const MAX_H = 200

const COLORS = {
  sky: '#070a14',
  edge: '#2c3450',
  visited: '#8fb3d0',
  next: '#ffe070',
  hazard: '#ff6b5e',
  ring: '#ffffff',
  number: '#ffe070',
  goal: '#60e0ff',
} as const

/** 3×5 ドットの数字（行き先の番号を描く） */
const DIGITS: Readonly<Record<string, readonly string[]>> = {
  '1': ['.n.', 'nn.', '.n.', '.n.', 'nnn'],
  '2': ['nn.', '..n', '.n.', 'n..', 'nnn'],
  '3': ['nn.', '..n', '.n.', '..n', 'nn.'],
  '4': ['n.n', 'n.n', 'nnn', '..n', '..n'],
}

/** 目的地の旗 */
const FLAG = ['gggg', 'gggg', 'g...', 'g...']

export interface NodePoint {
  readonly node: RouteNode
  readonly x: number
  readonly y: number
}

/** 段を左から右へ、同じ段の候補を上下に並べた、各寄港地の位置 */
export function layoutRoute(run: RunState): NodePoint[] {
  const layers = Math.max(1, layerCount(run.setup.route))
  const step = layers > 1 ? (ROUTE_W - MARGIN_X * 2) / (layers - 1) : 0
  return run.setup.route.nodes.map((node) => {
    const same = run.setup.route.nodes.filter((n) => n.layer === node.layer)
    const k = same.indexOf(node)
    return { node, x: Math.round(MARGIN_X + node.layer * step), y: Math.round(ROUTE_H / 2 + (k - (same.length - 1) / 2) * ROW_GAP) }
  })
}

/** 2点を結ぶ点線（dash ドットおきに塗る。0 なら実線） */
function line(p: Painter, a: NodePoint, b: NodePoint, color: string, dash: number, frame: number): void {
  const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))
  for (let i = 0; i <= steps; i++) {
    if (dash > 0 && (i + frame) % (dash * 2) >= dash) continue
    const t = steps === 0 ? 0 : i / steps
    p.put(Math.round(a.x + (b.x - a.x) * t), Math.round(a.y + (b.y - a.y) * t), color)
  }
}

function planet(p: Painter, at: NodePoint, data: GameData, dim: boolean): void {
  const place = data.places[at.node.place]
  const color = place?.look.color ?? '#8fa3b3'
  const accent = place?.look.accent ?? '#5a6a7a'
  for (let y = -PLANET_R; y <= PLANET_R; y++) {
    for (let x = -PLANET_R; x <= PLANET_R; x++) {
      if (x * x + y * y > PLANET_R * PLANET_R + 1) continue
      const light = (-x - y) / (PLANET_R * 2) + 0.75
      const base = Math.sin(y * 1.3 + hashOf(at.node.place)) > 0.5 ? accent : color
      p.put(at.x + x, at.y + y, shade(base, dim ? light * 0.45 : light))
    }
  }
}

function stars(p: Painter, seed: number, frame: number): void {
  p.rect(0, 0, ROUTE_W, ROUTE_H, COLORS.sky)
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(noise(i, 1, seed) * ROUTE_W)
    const y = Math.floor(noise(i, 2, seed) * ROUTE_H)
    const twinkle = (i + frame) % 9 === 0
    p.put(x, y, twinkle ? '#ffffff' : noise(i, 3, seed) > 0.7 ? '#6f7d92' : '#3a4252')
  }
}

function paintRoute(p: Painter, run: RunState, data: GameData, frame: number): void {
  const points = layoutRoute(run)
  const at = (id: string) => points.find((pt) => pt.node.id === id)
  const here = at(run.node)
  const next = nextNodes(run.setup.route, run.node)
  stars(p, run.seed, frame)
  points.forEach((a) =>
    points.filter((b) => b.node.layer === a.node.layer + 1).forEach((b) => line(p, a, b, COLORS.edge, 1, 0)),
  )
  const trail = run.visited.flatMap((id) => at(id) ?? [])
  trail.slice(1).forEach((b, i) => line(p, trail[i] as NodePoint, b, COLORS.visited, 0, 0))
  next.forEach((n) => {
    const b = at(n.id)
    const hazard = run.setup.route.hazards[`${run.node}>${n.id}`]
    if (here && b) line(p, here, b, hazard ? COLORS.hazard : COLORS.next, 2, frame)
  })
  points.forEach((pt) => planet(p, pt, data, pt.node.layer > (here?.node.layer ?? 0) + 1))
  next.forEach((n, i) => {
    const b = at(n.id)
    if (b) stamp(p, b.x - 1, b.y - PLANET_R - 7, DIGITS[String(i + 1)] ?? [], { n: COLORS.number })
  })
  const goal = points[points.length - 1]
  if (goal) stamp(p, goal.x + PLANET_R, goal.y - PLANET_R - 4, FLAG, { g: COLORS.goal })
  if (here && frame % 2 === 0) {
    for (let a = 0; a < 16; a++) {
      const t = (a / 16) * Math.PI * 2
      p.put(here.x + Math.round(Math.cos(t) * (PLANET_R + 2)), here.y + Math.round(Math.sin(t) * (PLANET_R + 2)), COLORS.ring)
    }
  }
}

/** 航路図のキャンバス。今いる寄港地、通ってきた道、次に行ける寄港地（番号つき）と目的地を描く。 */
export function routeCanvas(run: RunState, data: GameData): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.className = 'route-canvas'
  const next = nextNodes(run.setup.route, run.node)
  const names = next.map((n, i) => `${i + 1}. ${data.places[n.place]?.name ?? ''}`)
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', `航路図。次に行ける所：${names.join('、') || 'なし'}`)
  return animate(canvas, (frame) => {
    const room = Math.min(canvas.parentElement?.clientWidth ?? 480, 720)
    const scale = Math.min(fitScale(room, ROUTE_W), fitScale(MAX_H, ROUTE_H))
    paintRoute(createPainter(ROUTE_W, ROUTE_H, scale, canvas), run, data, frame)
  })
}
