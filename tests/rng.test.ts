import { describe, expect, it } from 'vitest'
import { createRng, deriveSeed, pick, shuffle } from '../src/engine/rng'

describe('rng', () => {
  it('同じシードからは同じ数列が出る', () => {
    const a = createRng(42)
    const b = createRng(42)
    const seqA = [a.next(), a.next(), a.next()]
    const seqB = [b.next(), b.next(), b.next()]
    expect(seqA).toEqual(seqB)
    seqA.forEach((v) => {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    })
  })

  it('int は範囲内の整数を返す', () => {
    const r = createRng(7)
    for (let i = 0; i < 200; i++) {
      const v = r.int(3, 5)
      expect([3, 4, 5]).toContain(v)
    }
  })

  it('pick は配列の要素を返し、空配列では例外を投げる', () => {
    const r = createRng(1)
    expect(['a', 'b']).toContain(pick(r, ['a', 'b']))
    expect(() => pick(r, [])).toThrow()
  })

  it('shuffle は元の配列を変えずに並べ替える', () => {
    const r = createRng(3)
    const original = [1, 2, 3, 4, 5]
    const result = shuffle(r, original)
    expect(original).toEqual([1, 2, 3, 4, 5])
    expect([...result].sort()).toEqual([1, 2, 3, 4, 5])
  })

  it('deriveSeed は入力ごとに異なる値を返す', () => {
    expect(deriveSeed(1, 0)).not.toBe(deriveSeed(1, 1))
    expect(deriveSeed(1, 0)).toBe(deriveSeed(1, 0))
  })
})
