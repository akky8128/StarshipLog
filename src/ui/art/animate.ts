/** 絵を少しずつ動かす間隔（ミリ秒） */
const TICK = 450

const live = new Set<{ canvas: HTMLCanvasElement; draw: (frame: number) => void }>()
let timer: number | null = null
let frame = 0

function tick(): void {
  frame++
  live.forEach((entry) => {
    if (entry.canvas.isConnected) entry.draw(frame)
    else live.delete(entry)
  })
  if (live.size === 0 && timer !== null) {
    window.clearInterval(timer)
    timer = null
  }
}

/** 動きを減らす設定なら、絵は止めたままにする */
export function prefersStill(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** キャンバスを描き、画面にあるあいだ一定の間隔で描き直す（水面・明かりの瞬き） */
export function animate(canvas: HTMLCanvasElement, draw: (frame: number) => void): HTMLCanvasElement {
  draw(frame)
  // 画面に置かれた後、置き場所の大きさに合わせて描き直す（描画の前なのでちらつかない）
  requestAnimationFrame(() => {
    if (canvas.isConnected) draw(frame)
  })
  if (prefersStill()) return canvas
  live.add({ canvas, draw })
  if (timer === null) timer = window.setInterval(tick, TICK)
  return canvas
}
