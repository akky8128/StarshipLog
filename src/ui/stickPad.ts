import { isCompact } from './device'
import { h } from './dom'
import type { StickVector } from './stick'

/** スティックをいっぱいに倒したときの指の動き（CSS ピクセル） */
const RADIUS = 56

/** 指の動きを、-1〜1 のスティックの倒しにする（円の外は縁に揃える） */
export function vectorOf(dx: number, dy: number, radius = RADIUS): StickVector {
  const length = Math.hypot(dx, dy)
  const k = length > radius ? radius / length : 1
  return { dx: (dx * k) / radius, dy: (dy * k) / radius }
}

/**
 * 宇宙の画面に仮想スティックを付ける。触れた所にスティックが出て、なぞった向きへ船が向き、噴射する。
 * 指を離すと止める（慣性はそのまま）。
 */
export function attachStick(area: HTMLElement, onVector: (vector: StickVector | null) => void): void {
  const knob = h('div', { class: 'stick-knob' })
  const ring = h('div', { class: 'stick-ring', attrs: { 'aria-hidden': 'true' } }, knob)
  area.append(ring)
  let origin: { x: number; y: number; id: number } | null = null
  const place = (el: HTMLElement, x: number, y: number): void => {
    el.style.transform = `translate(${x}px, ${y}px)`
  }
  const release = (event: PointerEvent): void => {
    if (!origin || event.pointerId !== origin.id) return
    origin = null
    ring.classList.remove('active')
    onVector(null)
  }
  area.addEventListener('pointerdown', (event) => {
    // パソコンではキーで飛ぶので、マウスで引っぱっても操縦しない（スマホの配置なら受け付ける）
    if (event.button !== 0 || (event.pointerType === 'mouse' && !isCompact())) return
    if (origin || (event.target as HTMLElement).closest('button')) return
    const rect = area.getBoundingClientRect()
    origin = { x: event.clientX, y: event.clientY, id: event.pointerId }
    ring.classList.add('active')
    place(ring, event.clientX - rect.left, event.clientY - rect.top)
    place(knob, 0, 0)
    event.preventDefault()
    try {
      // 指が画面の外へ出ても、離すまでスティックを追う
      area.setPointerCapture(event.pointerId)
    } catch {
      // 追えなくても、画面の中では動かせる
    }
  })
  area.addEventListener('pointermove', (event) => {
    if (!origin || event.pointerId !== origin.id) return
    const v = vectorOf(event.clientX - origin.x, event.clientY - origin.y)
    place(knob, v.dx * RADIUS, v.dy * RADIUS)
    onVector(v)
  })
  ;['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => area.addEventListener(type, (e) => release(e as PointerEvent)))
}
