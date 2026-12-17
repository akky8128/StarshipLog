import { describe, expect, it } from 'vitest'
import { EMPTY_RECORDS, MAX_RECENT, finishRunRecord, startRunRecord, syncRecords } from '../src/engine/records'
import { createRun } from '../src/engine/run'
import {
  BROKEN_RUN_KEY,
  RECORDS_KEY,
  RUN_KEY,
  clearRun,
  discardBrokenRun,
  loadRecords,
  loadRun,
  saveRecords,
  saveRun,
  type KeyValueStore,
} from '../src/engine/save'
import { fixtureData } from './fixture'

const data = fixtureData()

function memoryStore(): KeyValueStore & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  }
}

describe('セーブ', () => {
  it('保存した周をそのまま読み込める', () => {
    const store = memoryStore()
    const run = createRun('ソラ', 5, data)
    saveRun(store, run)
    expect(loadRun(store, data)).toEqual({ status: 'ok', run })
  })

  it('前の形の保存（記録が文字列だけ）も、新しい形にして読み込める', () => {
    const store = memoryStore()
    const run = createRun('ソラ', 5, data)
    const { left: _left, seen: _seen, ...rest } = run
    store.setItem(RUN_KEY, JSON.stringify({ ...rest, version: 2, log: ['古い記録'] }))
    const loaded = loadRun(store, data)
    expect(loaded.status).toBe('ok')
    if (loaded.status !== 'ok') return
    expect(loaded.run.version).toBe(3)
    expect(loaded.run.seen).toEqual([])
    expect(loaded.run.left).toEqual([])
    expect(loaded.run.log).toEqual([{ text: '古い記録', choice: null, quote: null, place: null, area: null, side: false }])
  })

  it('保存がなければ none、壊れていれば broken', () => {
    const store = memoryStore()
    expect(loadRun(store, data).status).toBe('none')
    store.setItem(RUN_KEY, '{ broken json')
    expect(loadRun(store, data).status).toBe('broken')
    store.setItem(RUN_KEY, JSON.stringify({ version: 1, hello: 'world' }))
    expect(loadRun(store, data).status).toBe('broken')
  })

  it('今のデータにない場面を指す保存は読み込まない', () => {
    const store = memoryStore()
    const run = { ...createRun('ソラ', 5, data), mode: { kind: 'scene' as const, scene: 'deleted_scene' } }
    saveRun(store, run)
    expect(loadRun(store, data).status).toBe('broken')
  })

  it('今のデータにない物語・抽選・章を持つ保存は読み込まない', () => {
    const store = memoryStore()
    const run = createRun('ソラ', 5, data)
    saveRun(store, { ...run, setup: { ...run.setup, picks: { ...run.setup.picks, identity: 'removed' } } })
    expect(loadRun(store, data).status).toBe('broken')
    saveRun(store, { ...run, setup: { ...run.setup, story: 'removed_story' } })
    expect(loadRun(store, data).status).toBe('broken')
    saveRun(store, { ...run, chapter: 'removed_chapter' })
    expect(loadRun(store, data).status).toBe('broken')
  })

  it('保存の後に物語の場面が増えた・場所が消えた保存は読み込まない（場面が出ず詰むのを防ぐ）', () => {
    const store = memoryStore()
    const run = createRun('ソラ', 5, data)
    const [first, ...rest] = Object.entries(run.setup.beats)
    expect(first).toBeDefined()
    const withoutBeat = { ...run, setup: { ...run.setup, beats: Object.fromEntries(rest) } }
    saveRun(store, withoutBeat)
    expect(loadRun(store, data).status).toBe('broken')
    const lostPoi = { ...run, setup: { ...run.setup, beats: { ...run.setup.beats, [first?.[0] ?? '']: { poi: 'nowhere', slot: null } } } }
    saveRun(store, lostPoi)
    expect(loadRun(store, data).status).toBe('broken')
    saveRun(store, { ...run, poi: 'nowhere' })
    expect(loadRun(store, data).status).toBe('broken')
  })

  it('読み込むとき、記録の数を上限までに丸める', () => {
    const store = memoryStore()
    const run = createRun('ソラ', 5, data)
    const entry = (i: number, side: boolean) => ({ text: `記録${i}`, choice: null, quote: null, place: null, area: null, side })
    const log = [...Array.from({ length: 15 }, (_, i) => entry(i, false)), ...Array.from({ length: 4 }, (_, i) => entry(i, true))]
    saveRun(store, { ...run, log })
    const loaded = loadRun(store, data)
    if (loaded.status !== 'ok') throw new Error('読み込めない')
    expect(loaded.run.log.filter((l) => !l.side).map((l) => l.text)).toEqual(log.slice(3, 15).map((l) => l.text))
    expect(loaded.run.log.filter((l) => l.side)).toHaveLength(2)
  })

  it('壊れた保存は消す前に控えを残す', () => {
    const store = memoryStore()
    store.setItem(RUN_KEY, '{ broken json')
    discardBrokenRun(store)
    expect(store.getItem(RUN_KEY)).toBeNull()
    expect(store.getItem(BROKEN_RUN_KEY)).toBe('{ broken json')
  })

  it('周を消すと続きはなくなる', () => {
    const store = memoryStore()
    saveRun(store, createRun('ソラ', 5, data))
    clearRun(store)
    expect(loadRun(store, data).status).toBe('none')
  })
})

describe('周をまたぐ記録', () => {
  it('周の開始・途中・結末が記録に残る', () => {
    const run = createRun('ソラ', 5, data)
    const started = startRunRecord(EMPTY_RECORDS, run)
    expect(started.runs).toBe(1)
    expect(started.histories).toEqual([run.setup.picks['history']])

    const progressed = { ...run, learned: ['identity'], discovered: ['swarm'] }
    const synced = syncRecords(started, progressed)
    expect(synced.learned).toEqual([`identity:${run.setup.picks['identity']}`])
    expect(synced.aliens).toEqual(['swarm'])
    // 何も増えなければ同じ記録を返す（毎歩の無駄な保存を避ける）
    expect(syncRecords(synced, progressed)).toBe(synced)

    const finished = finishRunRecord(synced, progressed, 'good', '2026-12-16')
    expect(finished.endings).toEqual({ good: 1 })
    expect(finished.recent[0]).toEqual({ name: 'ソラ', story: 'test', ending: 'good', date: '2026-12-16' })
  })

  it('最近の周は決まった数までしか残さない', () => {
    const run = createRun('ソラ', 5, data)
    let records = EMPTY_RECORDS
    for (let i = 0; i < MAX_RECENT + 3; i++) records = finishRunRecord(records, run, 'good', `d${i}`)
    expect(records.recent).toHaveLength(MAX_RECENT)
    expect(records.endings['good']).toBe(MAX_RECENT + 3)
  })

  it('記録を保存して読み込める。壊れていれば空の記録になる', () => {
    const store = memoryStore()
    const records = finishRunRecord(EMPTY_RECORDS, createRun('ソラ', 5, data), 'good', 'd')
    saveRecords(store, records)
    expect(loadRecords(store)).toEqual(records)
    store.setItem(RECORDS_KEY, 'null')
    expect(loadRecords(store)).toEqual(EMPTY_RECORDS)
  })
})

describe('前の形の保存の補い', () => {
  it('燃料の値段を持たない保存は、歴史の値段で補って読み込む', () => {
    const store = memoryStore()
    const run = createRun('ソラ', 5, data)
    const { fuelPrice, ...oldSetup } = run.setup
    saveRun(store, { ...run, setup: oldSetup } as unknown as typeof run)
    const loaded = loadRun(store, data)
    expect(loaded.status === 'ok' ? loaded.run.setup.fuelPrice : null).toBe(fuelPrice)
  })
})
