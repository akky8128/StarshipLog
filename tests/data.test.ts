import { describe, expect, it } from 'vitest'
import { loadGameData } from '../src/data/index'
import { validateData } from '../src/data/validate'

describe('ゲームデータ', () => {
  it('検証で矛盾が見つからない', () => {
    expect(validateData(loadGameData())).toEqual([])
  })
})
