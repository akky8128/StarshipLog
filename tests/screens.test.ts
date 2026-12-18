// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest'
import { EMPTY_RECORDS } from '../src/engine/records'
import type { Action, RunState } from '../src/engine/state'
import type { UiActions, UiContext, UiState } from '../src/ui/app'
import { FRESH_PAGER } from '../src/ui/appState'
import { shotsFor } from '../src/ui/cinema'
import { handleKey } from '../src/ui/keys'
import { renderScreen } from '../src/ui/render'
import { fixtureData, startRun } from './fixture'

const data = fixtureData()

beforeAll(() => {
  // jsdom はキャンバスに描けないので、描かずに進める
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext
  globalThis.requestAnimationFrame = ((fn: FrameRequestCallback) => setTimeout(() => fn(0), 0)) as typeof requestAnimationFrame
})

/** 押されたボタンを記録するだけの操作 */
function recorder(): { actions: UiActions; calls: string[]; dispatched: Action[] } {
  const calls: string[] = []
  const dispatched: Action[] = []
  const actions = new Proxy({} as UiActions, {
    get: (_, name: string) => (arg: unknown) => {
      calls.push(`${name}:${typeof arg === 'string' ? arg : ''}`)
      if (name === 'dispatch') dispatched.push(arg as Action)
    },
  })
  return { actions, calls, dispatched }
}

function state(patch: Partial<UiState>): UiState {
  return {
    screen: 'game',
    run: null,
    records: EMPTY_RECORDS,
    nameDraft: '',
    inventoryOpen: false,
    journalOpen: false,
    pending: null,
    confirm: null,
    notice: null,
    wholeMap: false,
    facing: 'down',
    cinema: [],
    ...FRESH_PAGER,
    ...patch,
  }
}

function render(patch: Partial<UiState>): { root: HTMLElement; calls: string[]; dispatched: Action[] } {
  const { actions, calls, dispatched } = recorder()
  const ctx: UiContext = { state: state(patch), data, actions, hasSave: false }
  const root = renderScreen(ctx)
  document.body.replaceChildren(root)
  return { root, calls, dispatched }
}

function click(root: HTMLElement, label: string): void {
  const target = [...root.querySelectorAll('button')].find((b) => b.textContent?.includes(label))
  if (!target) throw new Error(`ボタンがありません: ${label}`)
  target.click()
}

/** 支度を済ませて出発地から飛び立ち、航路図を見ている状態 */
function inOrbit(): RunState {
  return { ...startRun(data), chapter: 'go', landed: false, mode: { kind: 'route' } }
}

describe('画面', () => {
  it('タイトルに第3版と出る', () => {
    const { root } = render({ screen: 'title' })
    expect(root.textContent).toContain('第3版')
  })

  it('名前の次に、主人公の服装を4つから選ぶ。前に選んだ服装にカーソルを置く', () => {
    const { root, calls } = render({ screen: 'outfit', pending: { name: 'ソラ', seed: 1, job: 'pilot', outfit: 'jacket' } })
    const options = root.querySelectorAll<HTMLButtonElement>('.outfit-option')
    expect([...options].map((b) => b.querySelector('.item-name')?.textContent)).toEqual(['宇宙服', '作業着', 'フライトジャケット', 'コート'])
    expect(options[2]?.getAttribute('aria-pressed')).toBe('true')
    expect(options[0]?.querySelector('canvas')).not.toBeNull()
    options[1]?.click()
    expect(calls).toContain('pickOutfit:overalls')
  })

  it('職業を明かし、合う依頼を選べる', () => {
    const { root, calls } = render({ screen: 'job', pending: { name: 'ソラ', seed: 1, job: 'pilot', outfit: 'suit' } })
    expect(root.querySelector('.job-name')?.textContent).toBe('操縦士')
    expect(root.textContent).toContain('燃料+10')
    expect(root.querySelectorAll('.offer')).toHaveLength(1)
    click(root, 'この依頼を受ける')
    expect(calls).toContain('pickScenario:trip')
  })

  it('状態の欄に、船の時間と故郷の時間を出す', () => {
    const { root } = render({ run: { ...startRun(data), clock: { ship: 30, home: 3653 } } })
    expect(root.querySelector('.clocks')?.textContent).toContain('船の時間30日')
    expect(root.querySelector('.clocks')?.textContent).toContain('故郷の時間10年')
  })

  it('航路図に次の行き先と、かかる燃料と時間を出し、選ぶと向かう', () => {
    const run = inOrbit()
    const { root, dispatched } = render({ run })
    const options = root.querySelectorAll('.route-option')
    expect(options.length).toBeGreaterThan(0)
    expect(options[0]?.textContent).toMatch(/燃料 \d+/)
    const go = options[0]?.querySelector<HTMLButtonElement>('button:not([disabled])')
    go?.click()
    expect(dispatched[0]).toMatchObject({ type: 'travel' })
    click(root, '降りる')
    click(root, '船内へ')
    expect(dispatched.slice(1)).toEqual([{ type: 'land' }, { type: 'shipMenu' }])
  })

  it('危険な航路では、迂回するか突っ切るかを選ぶ', () => {
    const base = inOrbit()
    const next = base.setup.route.nodes.filter((n) => n.layer === 1)
    const hazards = Object.fromEntries(next.map((n) => [`${base.node}>${n.id}`, 'storm']))
    const run = { ...base, setup: { ...base.setup, route: { ...base.setup.route, hazards } } }
    const { root, dispatched } = render({ run })
    click(root, '迂回する')
    click(root, '突っ切る')
    expect(dispatched.map((a) => (a.type === 'travel' ? a.through : null))).toEqual([false, true])
    expect(root.textContent).toContain('嵐')
  })

  it('まだ出られない時は、理由だけを出す', () => {
    const { root } = render({ run: { ...inOrbit(), chapter: 'prep' } })
    expect(root.querySelector('.route-block')?.textContent).toBe('まだ支度が済んでいない。')
    expect(root.querySelectorAll('.route-option')).toHaveLength(0)
  })

  it('燃料が足りない行き先は選べない', () => {
    const base = inOrbit()
    const { root } = render({ run: { ...base, stats: { ...base.stats, fuel: 0 } } })
    expect(root.textContent).toContain('燃料が足りない')
    expect(root.querySelectorAll('.route-option button:not([disabled])')).toHaveLength(0)
  })

  it('宇宙にいる間は、場面の最中でも十字ボタンを出さない', () => {
    const scene = Object.keys(data.scenes)[0] ?? ''
    const inSpace = render({ run: { ...inOrbit(), mode: { kind: 'scene', scene } } }).root
    expect(inSpace.querySelector('.walk-pad')).toBeNull()
    const onGround = render({ run: { ...startRun(data), mode: { kind: 'scene', scene } } }).root
    expect(onGround.querySelector('.walk-pad')).not.toBeNull()
  })

  it('演出の間は、地図や場面の代わりに演出を映し、クリックかキーで飛ばせる', () => {
    const run = startRun(data)
    const [shot] = shotsFor(run, { ...run, landed: false, mode: { kind: 'route' } }, data)
    if (!shot) throw new Error('no shot')
    const { root, calls } = render({ run, cinema: [shot] })
    expect(root.querySelector('.cinema-caption')?.textContent).toContain('飛び立つ')
    expect(root.querySelector('.ground-canvas')).toBeNull()
    ;(root.querySelector('.cinema') as HTMLElement).click()
    expect(calls).toContain('endShot:')
    const keyed = recorder()
    expect(handleKey(new KeyboardEvent('keydown', { key: 'ArrowRight' }), { state: state({ run, cinema: [shot] }), data, actions: keyed.actions, hasSave: false })).toBe(true)
    expect(keyed.calls).toEqual([])
    handleKey(new KeyboardEvent('keydown', { key: 'Enter' }), { state: state({ run, cinema: [shot] }), data, actions: keyed.actions, hasSave: false })
    expect(keyed.calls).toEqual(['endShot:'])
  })

  it('航海日誌に、記した項目を新しい順に出す', () => {
    const run = { ...startRun(data), notes: ['note_world', 'note_alpha'] }
    const { root, calls } = render({ run, journalOpen: true })
    const titles = [...root.querySelectorAll('.journal-entry h3')].map((e) => e.textContent)
    expect(titles).toEqual(['アルファ', '世界'])
    click(root, '閉じる')
    expect(calls).toContain('toggleJournal:')
  })

  it('航海日誌の星図には、今回の旅で訪れた所だけを描く', () => {
    const run = startRun(data)
    const { root } = render({ run, journalOpen: true })
    click(root, '星図')
    const pane = [...root.querySelectorAll<HTMLElement>('.tab-pane')].find((p) => !p.hidden)
    expect(pane?.querySelectorAll('.chart-system')).toHaveLength(1)
    expect(pane?.textContent).toContain('a_portの地')
    expect(pane?.textContent).toContain('恒星から1番目の軌道')
    expect(pane?.textContent).not.toContain('b_baseの地')
    expect(pane?.textContent).not.toContain('？')
  })

  it('記録の星図は、まだ訪れていない所を名前を伏せた影で出す', () => {
    const records = { ...EMPTY_RECORDS, runs: 1, systems: ['alpha'], places: ['a_port'] }
    const { root } = render({ screen: 'records', records })
    expect(root.querySelectorAll('.chart-system')).toHaveLength(2)
    expect(root.querySelectorAll('.chart-system.unknown')).toHaveLength(1)
    expect(root.textContent).toContain('a_portの地')
    expect(root.textContent).not.toContain('a_rockの地')
    expect(root.textContent).not.toContain('b_baseの地')
  })

  it('記録の画面に、依頼・道中の出来事・星系を出す', () => {
    const records = { ...EMPTY_RECORDS, runs: 2, scenarios: ['trip'], outcomes: ['ev_test_ok'], systems: ['alpha'], endings: { trip_end: 1 } }
    const { root } = render({ screen: 'records', records })
    expect(root.textContent).toContain('結末 1 / 1')
    expect(root.textContent).toContain('結び 1 / 2')
    expect(root.textContent).toContain('助けた')
    expect(root.textContent).toContain('アルファ')
  })

  it('旅の記録に、寄り道の結びと二つの時計を出す', () => {
    const run: RunState = { ...startRun(data), resolved: { ev_test: 'ev_test_ok' }, clock: { ship: 400, home: 9000 }, mode: { kind: 'ending', ending: 'trip_end' } }
    const { root } = render({ run, endingSummary: true })
    expect(root.textContent).toContain('助けた')
    expect(root.textContent).toContain('故郷の時間')
  })

  it('航路図では数字キーで行き先を選ぶ。危険な航路なら、すぐには飛ばずにボタンへカーソルを置く', () => {
    const base = inOrbit()
    const calm = { ...base, setup: { ...base.setup, route: { ...base.setup.route, hazards: {} } } }
    const { actions, dispatched } = recorder()
    const press = (run: RunState, key: string) => handleKey(new KeyboardEvent('keydown', { key }), { state: state({ run }), data, actions, hasSave: false })
    expect(press(calm, '1')).toBe(true)
    expect(dispatched[0]).toMatchObject({ type: 'travel', through: false })
    expect(press(calm, '9')).toBe(false)
    const next = base.setup.route.nodes.filter((n) => n.layer === 1)
    const stormy = { ...base, setup: { ...base.setup, route: { ...base.setup.route, hazards: Object.fromEntries(next.map((n) => [`${base.node}>${n.id}`, 'storm'])) } } }
    const { root } = render({ run: stormy })
    expect(press(stormy, '1')).toBe(true)
    expect(dispatched).toHaveLength(1)
    expect(document.activeElement?.textContent).toContain('迂回する')
    expect(root.isConnected).toBe(true)
  })
})
