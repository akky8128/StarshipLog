/**
 * キャンバスを毎フレーム描き直す（なめらかな動き用）。draw が false を返すか、
 * キャンバスが画面から外れたら止まる。
 */
export function animateClock(canvas: HTMLCanvasElement, draw: (now: number) => boolean): void {
  let shown = false
  const step = (now: number): void => {
    if (canvas.isConnected) shown = true
    else if (shown) return
    if (draw(now)) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}
