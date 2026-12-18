import { describe, expect, it } from 'vitest'
import { loadGameData } from '../src/data/index'
import { validateData } from '../src/data/validate'

declare const process: { env: Record<string, string | undefined> }

// ONLY=envoy,ev_cargo のように書くと、そのシナリオ・イベントだけを読んで検査する（執筆中の確認用）
const only = process.env['ONLY']?.split(',').filter(Boolean)

describe('ゲームデータ', () => {
  it('形式どおりに読み込める', () => {
    expect(() => loadGameData(only)).not.toThrow()
  })

  it('矛盾がない', () => {
    const problems = validateData(loadGameData(only))
    // 一部だけ読んだ時は、ほかのシナリオが無いことによる指摘は気にしない
    const relevant = only ? problems.filter((p) => !p.startsWith('職業 ')) : problems
    expect(relevant).toEqual([])
  })
})
