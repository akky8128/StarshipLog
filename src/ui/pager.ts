import type { GameData } from '../data/schema'
import { recallCards } from '../engine/recall'
import { currentScene } from '../engine/scene'
import { renderPages, type Page } from '../engine/text'
import type { RunState } from '../engine/state'

/** 今めくっている文章（場面か結末）のページ */
export function currentPages(run: RunState, data: GameData): readonly Page[] {
  if (run.mode.kind === 'scene') return currentScene(run, data)?.pages ?? []
  if (run.mode.kind === 'ending') {
    const ending = data.endings[run.mode.ending]
    return ending ? renderPages(ending.text, run, data) : []
  }
  return []
}

export interface PagerState {
  readonly page: number
  readonly typed: boolean
}

/** 結末の前の回想を、まだ見ている途中か */
export function inRecall(state: { readonly recall: number; readonly endingSummary: boolean }, run: RunState, data: GameData): boolean {
  return run.mode.kind === 'ending' && !state.endingSummary && state.recall < recallCards(run, data).length
}

/** 最後のページまで出し終えたか（選択肢を出してよいか） */
export function pagerDone(pager: PagerState, pageCount: number): boolean {
  return pageCount === 0 || (pager.page >= pageCount - 1 && pager.typed)
}

/** クリック・Enter で進める。打ち途中なら全文を出し、出し終えていれば次のページへ。 */
export function advancePager(pager: PagerState, pageCount: number): PagerState {
  if (!pager.typed) return { ...pager, typed: true }
  if (pager.page < pageCount - 1) return { page: pager.page + 1, typed: false }
  return pager
}

/** 1文字ずつ表示する速さ（ミリ秒） */
export const TYPE_INTERVAL = 28

/**
 * 要素の文章を1文字ずつ出す。止めるための関数を返す。
 * 出し終えたら onDone を呼ぶ。
 */
export function typewrite(el: HTMLElement, text: string, onDone: () => void): () => void {
  const chars = [...text]
  let shown = 0
  el.textContent = ''
  const timer = window.setInterval(() => {
    shown++
    el.textContent = chars.slice(0, shown).join('')
    if (shown >= chars.length) {
      window.clearInterval(timer)
      onDone()
    }
  }, TYPE_INTERVAL)
  return () => window.clearInterval(timer)
}
