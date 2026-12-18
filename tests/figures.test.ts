import { describe, expect, it } from 'vitest'
import { OUTFITS } from '../src/data/schema'
import { figureRows, viewOf, type View } from '../src/ui/art/figures'
import { facingToward } from '../src/ui/art/objects'
import { personLookFor } from '../src/ui/art/people'

const VIEWS: readonly View[] = ['front', 'back', 'side']

describe('人の姿', () => {
  it('どの服装・向き・コマも12×12ドットで、2つのコマは脚だけが違う', () => {
    OUTFITS.forEach((outfit) =>
      VIEWS.forEach((view) => {
        const a = figureRows({ outfit, hair: 'long', kid: false }, view, 0)
        const b = figureRows({ outfit, hair: 'long', kid: false }, view, 1)
        expect(a, `${outfit} ${view}`).toHaveLength(12)
        a.forEach((row) => expect(row).toHaveLength(12))
        expect(a.slice(0, 9)).toEqual(b.slice(0, 9))
        expect(a.slice(9)).not.toEqual(b.slice(9))
      }),
    )
  })

  it('子どもは背が低く、上の2行が空く', () => {
    const kid = figureRows({ outfit: 'plain', hair: 'short', kid: true }, 'front', 0)
    expect(kid).toHaveLength(12)
    expect(kid.slice(0, 2).every((row) => !/[^.]/.test(row))).toBe(true)
  })

  it('髪型を頭に重ねる。宇宙服ではヘルメットに隠れる', () => {
    const short = figureRows({ outfit: 'plain', hair: 'short', kid: false }, 'front', 0)
    const tied = figureRows({ outfit: 'plain', hair: 'tied', kid: false }, 'front', 0)
    expect(short[1]?.[2]).toBe('.')
    expect(tied[1]?.[2]).toBe('h')
    expect(figureRows({ outfit: 'suit', hair: 'tied', kid: false }, 'front', 0)[1]?.[2]).toBe('.')
  })

  it('向きから、前・後ろ・横の絵を選ぶ', () => {
    expect(viewOf('down')).toBe('front')
    expect(viewOf('up')).toBe('back')
    expect(viewOf('left')).toBe('side')
    expect(viewOf('right')).toBe('side')
  })

  it('人は、主人公が隣にいればそちらを向き、離れていれば前を向く', () => {
    const npc = { x: 5, y: 5 }
    expect(facingToward(npc, { x: 6, y: 5 })).toBe('right')
    expect(facingToward(npc, { x: 4, y: 5 })).toBe('left')
    expect(facingToward(npc, { x: 5, y: 4 })).toBe('up')
    expect(facingToward(npc, { x: 5, y: 6 })).toBe('down')
    expect(facingToward(npc, { x: 7, y: 5 })).toBe('down')
  })

  it('見た目を書かなければ ID から決まり、書けばその通りになる', () => {
    expect(personLookFor('mio', null)).toEqual(personLookFor('mio', null))
    const look = personLookFor('mio', { kind: 'human', outfit: 'coat', hair: 'tied', color: '#123456', age: 'elder' })
    expect(look).toMatchObject({ outfit: 'coat', hair: 'tied', cloth: '#123456', hairColor: '#d8d8d0', kid: false })
    expect(personLookFor('kid', { kind: 'human', age: 'kid' }).kid).toBe(true)
  })
})
