import type { GameData } from '../data/schema'
import type { Transit } from '../data/schemaStory'
import { areaFor } from './area'
import { beatsHere, enterBeat, enterEvent, eventHere } from './beats'
import { check } from './conditions'
import { addUnique } from './effects'
import { buildContext, fill, renderPages } from './text'
import type { RunState } from './state'

export function transitFlag(id: string): string {
  return `transit:${id}`
}

/** 移動の途中に挟む、旅の途中の場面（無ければ null）。優先度の高いものから、書いた順に。 */
export function pickTransit(state: RunState, data: GameData, jump: boolean): Transit | null {
  const leg = jump ? 'jump' : 'local'
  const open = (data.scenarios[state.setup.scenario]?.transit ?? []).filter(
    (t) => ((t.leg ?? 'any') === 'any' || t.leg === leg) && (t.repeat || !state.flags[transitFlag(t.id)]) && check(t.when, state),
  )
  if (open.length === 0) return null
  const top = Math.max(...open.map((t) => t.priority ?? 0))
  return open.find((t) => (t.priority ?? 0) === top) ?? null
}

export function startTransit(state: RunState, transit: Transit): RunState {
  return { ...state, flags: { ...state.flags, [transitFlag(transit.id)]: true }, mode: { kind: 'scene', scene: transit.scene } }
}

function warpFlag(node: string): string {
  return `warp:${node}`
}

/** 降り立った時の一言。初めての星系なら日誌に記し、時の歪む場所なら故郷の時計を進める。 */
function arrivalNotes(state: RunState, data: GameData): RunState {
  const node = state.setup.route.nodes.find((n) => n.id === state.node)
  const place = node ? data.places[node.place] : undefined
  const system = node ? data.systems[node.system] : undefined
  if (!node || !place || !system) return state
  const firstTime = !state.notes.includes(system.note.id)
  const noted = firstTime ? { ...state, notes: addUnique(state.notes, system.note.id) } : state
  const greeting = renderPages(place.arrival ?? [], noted, data)[0]?.text ?? `${place.name}に降り立った。`
  const diary = firstTime ? `（日誌に「${system.note.title}」を記した）` : ''
  if (!place.timeWarp || noted.flags[warpFlag(node.id)]) return { ...noted, message: `${greeting}${diary}` }
  const warped = {
    ...noted,
    flags: { ...noted.flags, [warpFlag(node.id)]: true },
    clock: { ...noted.clock, home: noted.clock.home + place.timeWarp.homeDays },
  }
  return { ...warped, message: `${fill(place.timeWarp.text, buildContext(warped, data))}${diary}` }
}

/** 今いる寄港地の地上に降り立つ。降りるとすぐ始まる物語の場面やイベントがあれば、それを始める。 */
export function landHere(state: RunState, data: GameData): RunState {
  const node = state.setup.route.nodes.find((n) => n.id === state.node)
  const place = node ? data.places[node.place] : undefined
  if (!place) return state
  const area = areaFor(state.seed, place)
  const landed = arrivalNotes({ ...state, landed: true, arriving: false, x: area.start.x, y: area.start.y, mode: { kind: 'explore' } }, data)
  const auto = beatsHere(landed, data).find((b) => b.auto)
  if (auto) return enterBeat(landed, auto)
  const event = eventHere(landed, data)
  return event?.auto ? enterEvent(landed, event) : landed
}

/** 航路図から、今いる寄港地に（もう一度）降りる */
export function land(state: RunState, data: GameData): RunState {
  if (state.mode.kind !== 'route' || state.landed) return state
  return landHere(state, data)
}
