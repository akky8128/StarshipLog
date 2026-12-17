import { describe, expect, it } from 'vitest'
import { inputOf } from '../src/ui/flight'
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

describe('操縦の入力', () => {
  it('押しているキーから噴射と向きを決める', () => {
    expect(inputOf(new Set())).toEqual({ thrust: 0, turn: 0 })
    expect(inputOf(new Set(['thrust', 'left']))).toEqual({ thrust: 1, turn: -1 })
    expect(inputOf(new Set(['reverse', 'right']))).toEqual({ thrust: -1, turn: 1 })
    expect(inputOf(new Set(['left', 'right']))).toEqual({ thrust: 0, turn: 0 })
  })

  it('噴射と逆噴射を同時に押したら、噴射を優先する', () => {
    expect(inputOf(new Set(['thrust', 'reverse'])).thrust).toBe(1)
  })
})
