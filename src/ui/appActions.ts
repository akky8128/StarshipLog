import type { GameData } from '../data/schema'
import { reduce } from '../engine/game'
import { lastStory, startRunRecord, EMPTY_RECORDS } from '../engine/records'
import { createRng } from '../engine/rng'
import { createRun, randomName, sanitizeName } from '../engine/run'
import { clearRun, loadRun, saveRecords, saveRun } from '../engine/save'
import type { RunState } from '../engine/state'
import { FRESH_PAGER, PLAY_FAILED, newSeed, type UiActions, type UiState } from './appState'
import type { Flight } from './flight'
import { advancePager, currentPages, inRecall } from './pager'
import type { SafeStore } from './storage'

export interface ActionDeps {
  readonly root: HTMLElement
  readonly data: GameData
  readonly store: SafeStore
  readonly flight: Flight
  getState(): UiState
  set(patch: Partial<UiState>): void
  /** 画面を描き直さずに状態だけ変える（名前の入力中にカーソルを失わないように） */
  setQuiet(patch: Partial<UiState>): void
  commit(prev: RunState, run: RunState): void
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

function startRun(d: ActionDeps): void {
  const state = d.getState()
  const name = sanitizeName(state.nameDraft)
  if (name.length === 0) return
  clearRun(d.store)
  const run = createRun(name, newSeed(), d.data, lastStory(state.records))
  const records = startRunRecord(state.records, run)
  saveRecords(d.store, records)
  saveRun(d.store, run)
  d.set({ screen: 'game', run, records, inventoryOpen: false, confirm: null, notice: null, nameDraft: '', ...FRESH_PAGER })
}

function advance(d: ActionDeps): void {
  const state = d.getState()
  if (!state.run) return
  // 回想は1枚ずつめくる。最後の1枚の次から、結末の文章を1ページずつ出す
  if (inRecall(state, state.run, d.data)) return d.set({ recall: state.recall + 1, page: 0, typed: false })
  const next = advancePager(state, currentPages(state.run, d.data).length)
  if (next.page !== state.page || next.typed !== state.typed) d.set(next)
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
    continueRun: () => {
      const result = loadRun(store, data)
      if (result.status !== 'ok') return set({ notice: '続きのデータが見つかりませんでした。' })
      set({ screen: 'game', run: result.run, inventoryOpen: false, notice: null, ...FRESH_PAGER })
    },
    dispatch: (action) => {
      const prev = d.getState().run
      if (!prev || prev.mode.kind === 'ending') return
      const run = safeReduce(prev, action, data)
      if (run === null) return set({ notice: PLAY_FAILED })
      if (run !== prev) d.commit(prev, run)
    },
    advance: () => advance(d),
    showSummary: () => set({ endingSummary: true }),
    toggleInventory: (inventoryOpen) => set({ inventoryOpen }),
    backToTitle: () => set({ screen: 'title', run: null, inventoryOpen: false, confirm: null, ...FRESH_PAGER }),
    clearRecords: () => {
      saveRecords(store, EMPTY_RECORDS)
      set({ records: EMPTY_RECORDS, confirm: null })
    },
    hold: (key, down) => d.flight.hold(key, down),
  }
}
