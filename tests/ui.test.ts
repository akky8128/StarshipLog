import { describe, expect, it } from 'vitest'
import { advancePager, pagerDone } from '../src/ui/pager'

describe('ページ送り', () => {
  it('1回目で全文を出し、2回目で次のページへ進む', () => {
    const start = { page: 0, typed: false }
    const full = advancePager(start, 3)
    expect(full).toEqual({ page: 0, typed: true })
    expect(advancePager(full, 3)).toEqual({ page: 1, typed: false })
  })

  it('最後のページを出し終えたら、それ以上は進まない', () => {
    const last = { page: 2, typed: true }
    expect(advancePager(last, 3)).toBe(last)
  })

  it('最後のページを出し終えたときだけ、選択肢を出してよい', () => {
    expect(pagerDone({ page: 1, typed: true }, 3)).toBe(false)
    expect(pagerDone({ page: 2, typed: false }, 3)).toBe(false)
    expect(pagerDone({ page: 2, typed: true }, 3)).toBe(true)
    expect(pagerDone({ page: 0, typed: false }, 0)).toBe(true)
  })
})
