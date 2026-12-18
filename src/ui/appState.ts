import type { GameData, Outfit } from '../data/schema'
import { finishRunRecord, syncRecords, type Records } from '../engine/records'
import { clearRun, loadRecords, saveRecords, saveRun, type LoadResult } from '../engine/save'
import type { Cell } from '../engine/path'
import type { Action, Dir, RunState } from '../engine/state'
import type { Shot } from './cinema'
import type { SafeStore } from './storage'

export type Screen = 'title' | 'name' | 'outfit' | 'job' | 'game' | 'records'

/** 名前を決めてから、シナリオを選ぶまでの間に決まっていること */
export interface Pending {
  readonly name: string
  readonly seed: number
  readonly job: string
  /** 主人公の服装 */
  readonly outfit: Outfit
}

export interface UiState {
  readonly screen: Screen
  readonly run: RunState | null
  readonly records: Records
  readonly nameDraft: string
  readonly inventoryOpen: boolean
  /** 航海日誌を開いているか */
  readonly journalOpen: boolean
  /** 職業が決まり、シナリオを選んでいるところ */
  readonly pending: Pending | null
  readonly confirm: 'newGame' | 'clearRecords' | null
  readonly notice: string | null
  /** 場面・結末の文章を何ページ目までめくったか */
  readonly page: number
  /** 今のページを出し終えたか */
  readonly typed: boolean
  /** 結末の前の回想を、何枚目まで見たか */
  readonly recall: number
  /** 結末の文章を読み終え、旅の記録を見ているか */
  readonly endingSummary: boolean
  /** スマホで、地上の地図を拡大せず全体で見ているか */
  readonly wholeMap: boolean
  /** 主人公の向き（最後に動こうとした向き。絵のためだけに持つ） */
  readonly facing: Dir
  /** これから流す、離陸・移動・着陸の演出（先頭が今流れているもの） */
  readonly cinema: readonly Shot[]
}

export interface UiActions {
  goto(screen: Screen): void
  askConfirm(kind: UiState['confirm']): void
  setNameDraft(name: string): void
  rollName(): void
  /** 名前を決めて、服装・職業・シナリオの選択へ進む */
  startRun(): void
  /** 服装を選んで、職業の発表とシナリオの選択へ進む */
  pickOutfit(outfit: Outfit): void
  /** シナリオを選んで旅を始める */
  pickScenario(id: string): void
  continueRun(): void
  dispatch(action: Action): void
  advance(): void
  showSummary(): void
  toggleInventory(open: boolean): void
  toggleJournal(open: boolean): void
  backToTitle(): void
  clearRecords(): void
  /** 地上で1歩動き、押し続けている間は歩き続ける（十字ボタン用）。離したら stopWalking */
  walkHold(dir: Dir): void
  /** タップした所まで自動で歩く（人や物なら、ぶつかって話す・調べる） */
  walkTo(cell: Cell): void
  /** 歩き続けるのをやめる */
  stopWalking(): void
  /** スマホの地図の、拡大と全体の切り替え */
  toggleWholeMap(): void
  /** 流れている演出を終える（最後まで流れたか、飛ばした） */
  endShot(shot: Shot): void
}

export interface UiContext {
  readonly state: UiState
  readonly data: GameData
  readonly actions: UiActions
  readonly hasSave: boolean
}

export const SAVE_FAILED = 'このブラウザに保存できなくなりました。ページを閉じると、この周の続きは消えます。'
export const PLAY_FAILED = 'うまく進められませんでした。別の操作を試すか、タイトルに戻ってください。'
export const FRESH_PAGER = { page: 0, typed: false, recall: 0, endingSummary: false } as const

export function newSeed(): number {
  const buf = new Uint32Array(1)
  crypto.getRandomValues(buf)
  return buf[0] as number
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

/** 起動した時の画面の状態 */
export function initialState(loaded: LoadResult['status'], store: SafeStore): UiState {
  return {
    screen: 'title',
    run: null,
    records: loadRecords(store),
    nameDraft: '',
    inventoryOpen: false,
    journalOpen: false,
    pending: null,
    confirm: null,
    wholeMap: false,
    facing: 'down',
    cinema: [],
    ...FRESH_PAGER,
    notice:
      loaded === 'broken'
        ? '前回のセーブデータは今の版では読み込めませんでした。（控えを残してあります）'
        : store.unavailable()
          ? 'このブラウザでは保存ができません。ページを閉じると記録は消えます。'
          : null,
  }
}

/** 周を保存し、周をまたぐ記録を更新する。結末を迎えたら記録に残して、その周のセーブを消す。 */
function persist(store: SafeStore, run: RunState, records: Records): Records {
  if (run.mode.kind !== 'ending') {
    saveRun(store, run)
    const synced = syncRecords(records, run)
    if (synced !== records) saveRecords(store, synced)
    return synced
  }
  const finished = finishRunRecord(records, run, run.mode.ending, today())
  saveRecords(store, finished)
  clearRun(store)
  return finished
}

/** 地上を歩いているか、航路図を見ている（場面や店の途中でない）か */
export function isFree(run: RunState): boolean {
  return run.mode.kind === 'explore' || run.mode.kind === 'route'
}

/** 新しい周の状態を確定した時の、画面の状態の変化（保存もする） */
export function commitPatch(state: UiState, prev: RunState, run: RunState, store: SafeStore): Partial<UiState> {
  const records = persist(store, run, state.records)
  const newText = (run.mode.kind === 'scene' || run.mode.kind === 'ending') && run.mode !== prev.mode
  return {
    run,
    records,
    notice: store.unavailable() ? SAVE_FAILED : state.notice,
    inventoryOpen: isFree(run) ? state.inventoryOpen : false,
    journalOpen: isFree(run) ? state.journalOpen : false,
    ...(newText ? FRESH_PAGER : {}),
  }
}
