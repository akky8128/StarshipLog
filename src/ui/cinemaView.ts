import { animateClock } from './art/clock'
import { CINEMA_H, CINEMA_W, drawShot } from './art/cinema'
import { createPainter, fitScale } from './art/paint'
import type { UiContext } from './appState'
import { SHOT_MS, captionOf, type Shot } from './cinema'
import { byInput } from './device'
import { h, windowBox } from './dom'

/** 演出の絵の高さの上限（CSS ピクセル） */
const MAX_H = 260
/** 噴射の炎がゆらぐ間隔（ミリ秒） */
const FLICKER_MS = 110

/** 演出を始めた時刻。画面を描き直しても、途中から続ける */
const started = new WeakMap<Shot, number>()

/** 離陸・移動・着陸の演出。終わるか、クリック・タップ・キーで次へ進む */
export function renderCinema(ctx: UiContext, shot: Shot): HTMLElement {
  const canvas = document.createElement('canvas')
  canvas.className = 'cinema-canvas'
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', captionOf(shot))
  const box = windowBox('cinema', canvas, h('p', { class: 'cinema-caption' }, captionOf(shot)), h('p', { class: 'hint' }, byInput('クリック・Enter で飛ばす', 'タップで飛ばす')))
  box.addEventListener('click', () => ctx.actions.endShot(shot))
  const begin = started.get(shot) ?? performance.now()
  started.set(shot, begin)
  animateClock(canvas, (now) => {
    const elapsed = now - begin
    const room = Math.min(canvas.parentElement?.clientWidth ?? 480, 720)
    const scale = Math.min(fitScale(room, CINEMA_W), fitScale(MAX_H, CINEMA_H))
    drawShot(createPainter(CINEMA_W, CINEMA_H, scale, canvas), shot, elapsed / SHOT_MS[shot.kind], Math.floor(elapsed / FLICKER_MS))
    if (elapsed < SHOT_MS[shot.kind]) return true
    ctx.actions.endShot(shot)
    return false
  })
  return box
}
