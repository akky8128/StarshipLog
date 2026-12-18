import type { GameData } from '../data/schema'
import { check } from './conditions'
import { applyEffects, restMode } from './effects'
import { momentOf } from './logbook'
import { buildContext, fill, renderPages, resolveId, type Page } from './text'
import type { RunState } from './state'

export interface SceneChoiceView {
  /** 場面データの中での番号（見えない選択肢があっても変わらない） */
  readonly index: number
  readonly label: string
  /** 条件（お金など）が足りず、見えているが選べない */
  readonly locked: boolean
}

export interface SceneView {
  readonly id: string
  readonly pages: readonly Page[]
  readonly choices: readonly SceneChoiceView[]
}

export function currentScene(state: RunState, data: GameData): SceneView | null {
  if (state.mode.kind !== 'scene') return null
  const scene = data.scenes[state.mode.scene]
  if (!scene) return null
  const ctx = buildContext(state, data)
  return {
    id: scene.id,
    pages: renderPages(scene.text, state, data),
    choices: scene.choices
      .map((c, index) => ({ c, index }))
      .filter(({ c }) => check(c.when, state))
      .map(({ c, index }) => ({ index, label: fill(c.label, ctx), locked: !check(c.require, state) })),
  }
}

/** 別の場面や地上・宇宙から場面に入ったら、その場面の「入った時の効果」を起こす */
export function enterScene(prev: RunState | null, next: RunState, data: GameData): RunState {
  if (next.mode.kind !== 'scene') return next
  // 遊び方が変わっていなければ（何も起きない操作）、入り直していない。同じ場面へ移り直したなら、もう一度入る
  if (prev?.mode === next.mode) return next
  const enter = data.scenes[next.mode.scene]?.enter
  return enter ? applyEffects(next, enter, data) : next
}

/** 選択肢を選ぶ。効果を反映し、次の場面か、地上・宇宙へ戻る。 */
export function choose(state: RunState, index: number, data: GameData): RunState {
  if (state.mode.kind !== 'scene') return state
  const scene = data.scenes[state.mode.scene]
  const choice = scene?.choices[index]
  if (!choice || !check(choice.when, state) || !check(choice.require, state)) return state
  const ctx = buildContext(state, data)
  const pages = renderPages(scene.text, state, data)
  const moment = momentOf(state, fill(choice.label, ctx), pages[pages.length - 1]?.text ?? null)
  const seen = state.seen.includes(scene.id) ? state.seen : [...state.seen, scene.id]
  const applied = applyEffects({ ...state, message: null, seen }, choice.effects, data, moment)
  // 結末・店・出航など、効果で遊び方が変わったらそちらを優先する
  if (applied.mode !== state.mode) return applied
  if (choice.next) return { ...applied, mode: { kind: 'scene', scene: resolveId(choice.next, state.setup) } }
  return { ...applied, mode: restMode(applied) }
}
