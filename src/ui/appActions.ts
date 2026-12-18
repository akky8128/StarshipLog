import type { GameData } from '../data/schema'
import { reduce } from '../engine/game'
import { startRunRecord, EMPTY_RECORDS } from '../engine/records'
import { createRng } from '../engine/rng'
import { createRun, randomName, rollJob, sanitizeName } from '../engine/run'
import { clearRun, loadRun, saveRecords, saveRun } from '../engine/save'
import type { Action, RunState } from '../engine/state'
import { FRESH_PAGER, PLAY_FAILED, newSeed, type Pending, type UiActions, type UiState } from './appState'
import type { Walker } from './walker'
import { advancePager, currentPages, inRecall } from './pager'
import type { SafeStore } from './storage'

export interface ActionDeps {
  readonly root: HTMLElement
  readonly data: GameData
  readonly store: SafeStore
  readonly walker: Walker
  getState(): UiState
  set(patch: Partial<UiState>): void
  /** 画面を描き直さずに状態だけ変える（名前の入力中にカーソルを失わないように） */
  setQuiet(patch: Partial<UiState>): void
  commit(prev: RunState, run: RunState, extra?: Partial<UiState>): void
}

/** 遊びを1手進める。データの不備で進められなければ、止まらずに知らせる */
export function safeReduce(prev: RunState, action: Parameters<typeof reduce>[1], data: GameData): RunState | null {
  try {
    return reduce(prev, action, data)
  } catch (error: unknown) {
    console.error('遊びを進められませんでした', action, error)
    return null
  }
}

/** 名前を決めたら、周のシードで職業を決めて、シナリオの選択へ進む */
function startRun(d: ActionDeps): void {
  const state = d.getState()
  const name = sanitizeName(state.nameDraft)
  if (name.length === 0) return
  const seed = newSeed()
  const outfit = state.records.outfit ?? 'suit'
  d.set({ screen: 'outfit', pending: { name, seed, job: rollJob(seed, d.data).id, outfit }, confirm: null, notice: null })
}

function pickScenario(d: ActionDeps, scenarioId: string): void {
  const { pending, records } = d.getState()
  if (!pending) return
  const run = safeCreate(d, pending, scenarioId)
  if (!run) return d.set({ notice: 'この旅を始められませんでした。別の依頼を選んでください。' })
  clearRun(d.store)
  const started = startRunRecord(records, run)
  saveRecords(d.store, started)
  saveRun(d.store, run)
  d.set({ screen: 'game', run, records: started, pending: null, inventoryOpen: false, journalOpen: false, notice: null, nameDraft: '', ...FRESH_PAGER })
}

function safeCreate(d: ActionDeps, pending: Pending, scenarioId: string): RunState | null {
  try {
    return createRun(pending.name, pending.seed, d.data, scenarioId, pending.job, pending.outfit)
  } catch (error: unknown) {
    console.error('旅を始められませんでした', scenarioId, error)
    return null
  }
}

function advance(d: ActionDeps): void {
  const state = d.getState()
  if (!state.run) return
  // 回想は1枚ずつめくる。最後の1枚の次から、結末の文章を1ページずつ出す
  if (inRecall(state, state.run, d.data)) return d.set({ recall: state.recall + 1, page: 0, typed: false })
  const next = advancePager(state, currentPages(state.run, d.data).length)
  if (next.page !== state.page || next.typed !== state.typed) d.set(next)
}

/** 遊びを1手進めて画面に反映する（自動の歩きの1歩もここを通る） */
export function playStep(d: ActionDeps, action: Action): void {
  const state = d.getState()
  const prev = state.run
  if (!prev || prev.mode.kind === 'ending') return
  const run = safeReduce(prev, action, d.data)
  if (run === null) return d.set({ notice: PLAY_FAILED })
  // 歩こうとした向きを向く（壁にぶつかって動けなくても向きは変わる）
  const facing = action.type === 'move' ? { facing: action.dir } : {}
  if (run !== prev) return d.commit(prev, run, facing)
  if (action.type === 'move' && state.facing !== action.dir) d.set(facing)
}

export function createActions(d: ActionDeps): UiActions {
  const { data, store, set } = d
  return {
    goto: (screen) => set({ screen, confirm: null, notice: null }),
    askConfirm: (confirm) => set({ confirm }),
    setNameDraft: (nameDraft) => {
      d.setQuiet({ nameDraft })
      const start = d.root.querySelector<HTMLButtonElement>('[data-start]')
      if (start) start.disabled = sanitizeName(nameDraft).length === 0
    },
    rollName: () => set({ nameDraft: randomName(data, createRng(newSeed())) }),
    startRun: () => startRun(d),
    pickOutfit: (outfit) => {
      const { pending } = d.getState()
      if (pending) set({ screen: 'job', pending: { ...pending, outfit } })
    },
    pickScenario: (id) => pickScenario(d, id),
    continueRun: () => {
      const result = loadRun(store, data)
      if (result.status !== 'ok') return set({ notice: '続きのデータが見つかりませんでした。' })
      set({ screen: 'game', run: result.run, inventoryOpen: false, journalOpen: false, notice: null, cinema: [], ...FRESH_PAGER })
    },
    dispatch: (action) => {
      // 自分で動かしたら、タップで始めた自動の歩きはやめる
      if (action.type === 'move') d.walker.stop()
      playStep(d, action)
    },
    advance: () => advance(d),
    showSummary: () => set({ endingSummary: true }),
    toggleInventory: (inventoryOpen) => set({ inventoryOpen, journalOpen: false }),
    toggleJournal: (journalOpen) => set({ journalOpen, inventoryOpen: false }),
    backToTitle: () => set({ screen: 'title', run: null, pending: null, inventoryOpen: false, journalOpen: false, confirm: null, cinema: [], ...FRESH_PAGER }),
    clearRecords: () => {
      saveRecords(store, EMPTY_RECORDS)
      set({ records: EMPTY_RECORDS, confirm: null })
    },
    walkHold: (dir) => d.walker.hold(dir),
    walkTo: (cell) => d.walker.to(cell),
    stopWalking: () => d.walker.stop(),
    toggleWholeMap: () => set({ wholeMap: !d.getState().wholeMap }),
    endShot: (shot) => {
      // 最後まで流れたのと、飛ばしたのが重なっても、1つだけ進める
      const [current, ...rest] = d.getState().cinema
      if (current === shot) set({ cinema: rest })
    },
  }
}
