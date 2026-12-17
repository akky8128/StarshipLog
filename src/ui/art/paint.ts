/** ドット絵を描く小さな道具。1ドットを scale 個の画面ピクセルで塗る。 */
export interface Painter {
  readonly canvas: HTMLCanvasElement
  readonly ctx: CanvasRenderingContext2D | null
  /** 1ドットが、キャンバスの何画素か */
  readonly px: number
  /** 1ドットを塗る */
  put(x: number, y: number, color: string): void
  /** 長方形に塗る */
  rect(x: number, y: number, w: number, h: number, color: string): void
}

/** 画面の画素の細かさ（Retina なら2） */
export function pixelRatio(): number {
  return Math.max(1, Math.round(window.devicePixelRatio || 1))
}

/** 置ける幅から、1ドットを何ピクセルで描くかを決める（画面の画素の整数倍でくっきり描く） */
export function fitScale(room: number, dots: number, dpr = pixelRatio()): number {
  return Math.max(1, Math.floor((room * dpr) / dots)) / dpr
}

/**
 * 画面の解像度（Retina など）も考えて、くっきり描けるキャンバスを作る。
 * scale は1ドットの CSS ピクセル数。scale × 画素の細かさ が整数になるように渡す。
 */
export function createPainter(widthDots: number, heightDots: number, scale: number, canvas = document.createElement('canvas')): Painter {
  const dpr = pixelRatio()
  const px = Math.max(1, Math.round(scale * dpr))
  // 大きさが同じなら作り直さない（描き直すたびにバッファを確保しないように）
  if (canvas.width !== widthDots * px || canvas.height !== heightDots * px) {
    canvas.width = widthDots * px
    canvas.height = heightDots * px
  }
  canvas.style.width = `${(widthDots * px) / dpr}px`
  canvas.style.height = `${(heightDots * px) / dpr}px`
  const ctx = canvas.getContext('2d')
  // 前の描画でずらした原点を戻してから消す
  ctx?.setTransform(1, 0, 0, 1, 0, 0)
  ctx?.clearRect(0, 0, canvas.width, canvas.height)
  const rect = (x: number, y: number, w: number, h: number, color: string): void => {
    if (!ctx) return
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x) * px, Math.round(y) * px, w * px, h * px)
  }
  return { canvas, ctx, px, put: (x, y, color) => rect(x, y, 1, 1, color), rect }
}

/** 文字列から決まる数（同じ物はいつも同じ見た目にする） */
export function hashOf(text: string): number {
  let h = 2166136261
  for (const ch of text) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** 座標から決まる 0〜1 の数（地面の模様を散らす） */
export function noise(x: number, y: number, salt = 0): number {
  let h = Math.imul(x * 374761393 + y * 668265263 + salt * 1442695041, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** 色を明るく（amount > 1）・暗く（amount < 1）する */
export function shade(hex: string, amount: number): string {
  const digits = hex.replace('#', '')
  // #rgb は #rrggbb に広げる
  const full = digits.length === 3 ? [...digits].map((d) => d + d).join('') : digits.padEnd(6, '0').slice(0, 6)
  const n = parseInt(full, 16)
  const ch = (shift: number) => Math.max(0, Math.min(255, Math.round(((n >> shift) & 255) * amount)))
  return `#${[ch(16), ch(8), ch(0)].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

/** 文字で描いたドット絵を塗る。'.' と空白は透明。 */
export function stamp(p: Painter, x: number, y: number, rows: readonly string[], palette: Readonly<Record<string, string>>): void {
  rows.forEach((row, dy) =>
    [...row].forEach((ch, dx) => {
      const color = palette[ch]
      if (color) p.put(x + dx, y + dy, color)
    }),
  )
}
