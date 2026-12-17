import type { GameData } from '../src/data/schema'
import { reduce } from '../src/engine/game'
import { tileAt, visibleObjects, type PlacedObject } from '../src/engine/map'
import { createRng, type Rng } from '../src/engine/rng'
import { currentScene } from '../src/engine/scene'
import type { Action, Dir, RunState } from '../src/engine/state'
import { travelOptions } from '../src/engine/travel'
import { greedyAllocation } from '../src/minigames/repair'
import { hasSafePath } from '../src/minigames/pilot'
import type { MinigameState } from '../src/minigames/types'

/** 自動で1周を遊ぶテスト用のプレイヤー。行き止まりがないかを確かめる。 */
export interface BotResult {
  readonly state: RunState
  readonly actions: number
  readonly moves: number
}

const DIRS: readonly [Dir, number, number][] = [
  ['up', 0, -1],
  ['down', 0, 1],
  ['left', -1, 0],
  ['right', 1, 0],
]

function pathTo(state: RunState, data: GameData, target: PlacedObject, avoidHazard: boolean): Dir[] | null {
  const area = data.areas[state.area]
  if (!area) return null
  const blocked = new Set(visibleObjects(state, data).map((o) => `${o.x},${o.y}`))
  const start = `${state.x},${state.y}`
  const prev = new Map<string, [string, Dir] | null>([[start, null]])
  const queue: [number, number][] = [[state.x, state.y]]
  while (queue.length > 0) {
    const [x, y] = queue.shift() as [number, number]
    for (const [dir, dx, dy] of DIRS) {
      const nx = x + dx
      const ny = y + dy
      if (nx === target.x && ny === target.y) {
        const path: Dir[] = [dir]
        let k: string | undefined = `${x},${y}`
        while (k && prev.get(k)) {
          const [pk, pd] = prev.get(k) as [string, Dir]
          path.unshift(pd)
          k = pk
        }
        return path
      }
      const key = `${nx},${ny}`
      const tile = tileAt(area, nx, ny)
      if (!tile?.walkable || blocked.has(key) || prev.has(key)) continue
      if (avoidHazard && tile.hazard) continue
      prev.set(key, [`${x},${y}`, dir])
      queue.push([nx, ny])
    }
  }
  return null
}

function minigameMove(game: MinigameState, win: boolean, rng: Rng): Action {
  if (game.kind === 'cipher') {
    const guess = win ? game.code : game.code.map((s) => (s + 1) % game.symbolCount)
    return { type: 'cipherGuess', guess }
  }
  if (game.kind === 'repair') {
    return { type: 'repairApply', alloc: win ? greedyAllocation(game) : game.systems.map(() => 0) }
  }
  const deltas: (-1 | 0 | 1)[] = [-1, 0, 1]
  const rest = game.rows.slice(game.turn + 1)
  const pickDelta = deltas.find((d) => {
    const lane = Math.max(0, Math.min(game.lanes - 1, game.lane + d))
    const hit = game.rows[game.turn]?.[lane] ?? false
    return win ? !hit && hasSafePath(rest, lane) : hit
  })
  return { type: 'pilotStep', delta: pickDelta ?? deltas[rng.int(0, 2)] ?? 0 }
}

function nextTarget(state: RunState, data: GameData): PlacedObject | 'travel' | null {
  const objects = visibleObjects(state, data)
  if (state.area === data.world.startArea) {
    const id = state.flags['met_companion'] ? 'terminal' : 'companion'
    return objects.find((o) => o.id === id) ?? null
  }
  const site = ['site_clue', 'site_contact', 'site_truth']
    .map((id) => objects.find((o) => o.id === id))
    .find((o) => o !== undefined)
  return site ?? 'travel'
}

function wantedPlanet(state: RunState): string | undefined {
  const role = !state.flags['clue_done'] ? 'clue' : !state.flags['contact_done'] ? 'contact' : 'truth'
  const planet = state.setup.roles.find((r) => r.role === role)?.planet
  if (planet !== state.area) return planet
  return state.setup.roles.find((r) => r.role === 'truth')?.planet
}

function sceneChoice(state: RunState, data: GameData, rng: Rng, wantTravel: boolean): number {
  const view = currentScene(state, data)
  const choices = view?.choices ?? []
  if (view?.id === data.world.shipScene) {
    const byLabel = (prefix: string): number | undefined => choices.find((c) => c.label.startsWith(prefix))?.index
    if (state.stats.oxygen < 60) return byLabel('休む') ?? 0
    if (wantTravel) return byLabel('航行') ?? 0
    const talks = choices.filter((c) => c.label.includes('話す'))
    return talks[0]?.index ?? byLabel('やめる') ?? 0
  }
  const pick = choices[rng.int(0, choices.length - 1)]
  return pick?.index ?? 0
}

export function autoplay(data: GameData, start: RunState, opts: { win: boolean; seed: number }): BotResult {
  const rng = createRng(opts.seed)
  let state = start
  let actions = 0
  let moves = 0
  let wantTravel = false
  const act = (a: Action): void => {
    state = reduce(state, a, data)
    actions++
  }
  while (state.mode.kind !== 'ending' && actions < 5000) {
    const { mode } = state
    if (mode.kind === 'scene') {
      act({ type: 'choose', index: sceneChoice(state, data, rng, wantTravel) })
    } else if (mode.kind === 'minigame') {
      if (mode.game.status === 'playing') act(minigameMove(mode.game, opts.win, rng))
      else act({ type: 'minigameDone' })
    } else if (mode.kind === 'travel') {
      const target = wantedPlanet(state)
      const option = travelOptions(state, data).find((o) => o.planet === target && o.canGo)
      wantTravel = false
      act(option ? { type: 'travel', planet: option.planet } : { type: 'close' })
    } else if (mode.kind === 'shop') {
      act({ type: 'close' })
    } else {
      if (state.stats.oxygen < 20 && (state.items['oxygen_tank'] ?? 0) > 0) {
        act({ type: 'use', item: 'oxygen_tank' })
        continue
      }
      let target = nextTarget(state, data)
      if (target === 'travel' || state.stats.oxygen < 30) {
        wantTravel = target === 'travel'
        target = visibleObjects(state, data).find((o) => o.kind === 'ship') ?? null
      }
      if (!target) throw new Error(`目標が見つかりません: ${state.area}`)
      const path = pathTo(state, data, target, true) ?? pathTo(state, data, target, false)
      if (!path) throw new Error(`道が見つかりません: ${state.area} → ${target.id}`)
      const dir = path[0] as Dir
      act({ type: 'move', dir })
      moves++
    }
  }
  return { state, actions, moves }
}
