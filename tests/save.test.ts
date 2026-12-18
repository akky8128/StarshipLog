import { describe, expect, it } from 'vitest'
import { finishRunRecord, lastScenario, startRunRecord, syncRecords, EMPTY_RECORDS } from '../src/engine/records'
import { BROKEN_RUN_KEY, RECORDS_KEY, RUN_KEY, clearRun, discardBrokenRun, loadRecords, loadRun, saveRecords, saveRun, type KeyValueStore } from '../src/engine/save'
import { currentArea } from '../src/engine/area'
import { fixtureData, startRun } from './fixture'

const data = fixtureData()

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { dump(): Record<string, string> } {
  const items = new Map(Object.entries(initial))
  return {
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => void items.set(k, v),
    removeItem: (k) => void items.delete(k),
    dump: () => Object.fromEntries(items),
  }
}

const loadFrom = (run: object) => loadRun(memoryStore({ [RUN_KEY]: JSON.stringify(run) }), data)

describe('保存', () => {
  it('遊び方と、地上にいるかどうかが食い違う保存は読めない', () => {
    const run = startRun(data)
    expect(loadFrom({ ...run, landed: false, mode: { kind: 'explore' } }).status).toBe('broken')
    expect(loadFrom({ ...run, landed: true, mode: { kind: 'route' } }).status).toBe('broken')
    expect(loadFrom({ ...run, landed: false, mode: { kind: 'route' } }).status).toBe('ok')
  })

  it('通った寄港地や危険な航路が、航路図に無い寄港地を指す保存は読めない', () => {
    const run = startRun(data)
    expect(loadFrom({ ...run, visited: ['n0a', 'n7c'] }).status).toBe('broken')
    const route = { ...run.setup.route, hazards: { 'n0a>n7c': 'storm' } }
    expect(loadFrom({ ...run, setup: { ...run.setup, route } }).status).toBe('broken')
  })

  it('地図の作り方が変わって、立っている所が壁や地図の外になっていたら、降り立った所へ戻す', () => {
    const run = startRun(data)
    const start = currentArea(run, data)?.start
    const outside = loadFrom({ ...run, x: 400, y: 400 })
    expect(outside.status === 'ok' && { x: outside.run.x, y: outside.run.y }).toEqual(start)
    const ok = loadFrom(run)
    expect(ok.status === 'ok' && ok.run).toEqual(run)
  })

  it('保存した周をそのまま読み戻せる', () => {
    const store = memoryStore()
    const run = startRun(data)
    saveRun(store, run)
    expect(loadRun(store, data)).toEqual({ status: 'ok', run })
    clearRun(store)
    expect(loadRun(store, data)).toEqual({ status: 'none' })
  })

  it('第3版の新しい場所に保存し、第2版の保存は読まない', () => {
    expect(RUN_KEY).toBe('starship-log/run/v3')
    expect(RECORDS_KEY).toBe('starship-log/records/v3')
    const store = memoryStore({ 'space-text-rpg/run/v2': '{"version":3}' })
    expect(loadRun(store, data)).toEqual({ status: 'none' })
  })

  it('壊れた保存や、今のデータに無い場所を指す保存は読めない。控えに移して消せる', () => {
    const run = startRun(data)
    const broken = memoryStore({ [RUN_KEY]: '{oops' })
    expect(loadRun(broken, data)).toEqual({ status: 'broken' })
    const gone = memoryStore({ [RUN_KEY]: JSON.stringify({ ...run, node: 'n9z' }) })
    expect(loadRun(gone, data)).toEqual({ status: 'broken' })
    const lost = memoryStore({ [RUN_KEY]: JSON.stringify({ ...run, mode: { kind: 'scene', scene: 'nothing' } }) })
    expect(loadRun(lost, data)).toEqual({ status: 'broken' })
    discardBrokenRun(broken)
    expect(broken.dump()).toEqual({ [BROKEN_RUN_KEY]: '{oops' })
  })
})

describe('周をまたぐ記録', () => {
  it('遊んだシナリオ、イベントの結び、訪れた星系、結末を残す', () => {
    const run = startRun(data)
    const started = startRunRecord(EMPTY_RECORDS, run)
    expect(started.runs).toBe(1)
    expect(started.scenarios).toEqual(['trip'])
    const node = run.setup.route.nodes.find((n) => n.system === 'beta')
    if (!node) throw new Error('no node')
    const played = { ...run, visited: [...run.visited, node.id], resolved: { ev_test: 'ev_test_ok' } }
    const synced = syncRecords(started, played)
    expect(synced.outcomes).toEqual(['ev_test_ok'])
    expect(synced.systems).toEqual(['alpha', 'beta'])
    expect(syncRecords(synced, played)).toBe(synced)
    const done = finishRunRecord(synced, played, 'trip_end', '2026-12-18')
    expect(done.endings).toEqual({ trip_end: 1 })
    expect(done.recent[0]).toEqual({ name: 'ソラ', scenario: 'trip', job: 'pilot', ending: 'trip_end', date: '2026-12-18' })
    expect(lastScenario(done)).toBe('trip')
    const store = memoryStore()
    saveRecords(store, done)
    expect(loadRecords(store)).toEqual(done)
    expect(loadRecords(memoryStore({ [RECORDS_KEY]: '{"version":2}' }))).toEqual(EMPTY_RECORDS)
  })
})

describe('記録：降り立った場所と服装', () => {
  it('降り立った場所を記録し、旅を始めた時の服装を覚える', () => {
    const run = startRun(data)
    const started = startRunRecord(EMPTY_RECORDS, { ...run, setup: { ...run.setup, outfit: 'coat' } })
    expect(started.outfit).toBe('coat')
    const synced = syncRecords(started, run)
    const first = run.setup.route.nodes[0]?.place
    expect(synced.places).toEqual([first])
    expect(syncRecords(synced, run)).toBe(synced)
  })

  it('場所と服装の無い、前の記録も読める', () => {
    const { places: _p, outfit: _o, ...old } = { ...EMPTY_RECORDS, outfit: undefined }
    const store = memoryStore({ [RECORDS_KEY]: JSON.stringify(old) })
    expect(loadRecords(store).places).toEqual([])
    expect(loadRecords(store).outfit).toBeUndefined()
  })
})
