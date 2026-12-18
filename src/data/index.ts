import items from './json/items.json'
import world from './json/world.json'
import { buildGameData, type RawStory } from './load'
import type { GameData } from './schema'

type JsonFiles = Record<string, { default: unknown }>

const systemFiles: JsonFiles = import.meta.glob('./json/systems/*.json', { eager: true })
const sharedFiles: JsonFiles = import.meta.glob('./json/shared/*.json', { eager: true })
const scenarioFiles: JsonFiles = import.meta.glob('./json/scenarios/*/scenario.json', { eager: true })
const scenarioSceneFiles: JsonFiles = import.meta.glob('./json/scenarios/*/scenes*.json', { eager: true })
const eventFiles: JsonFiles = import.meta.glob('./json/events/*/event.json', { eager: true })
const eventSceneFiles: JsonFiles = import.meta.glob('./json/events/*/scenes*.json', { eager: true })

function sortedValues(files: JsonFiles, filter: (path: string) => boolean = () => true): unknown[] {
  return Object.keys(files)
    .filter(filter)
    .sort()
    .map((k) => (files[k] as { default: unknown }).default)
}

/** 定義ファイル（scenario.json・event.json）と、同じフォルダの場面ファイルをまとめる */
function stories(defs: JsonFiles, scenes: JsonFiles, defName: string, only?: readonly string[]): RawStory[] {
  return Object.keys(defs)
    .filter((path) => !only || only.some((id) => path.endsWith(`/${id}/${defName}`)))
    .sort()
    .map((path) => {
      const dir = path.slice(0, path.length - defName.length)
      return { def: (defs[path] as { default: unknown }).default, scenes: sortedValues(scenes, (p) => p.startsWith(dir)) }
    })
}

const namesAny = (defs: JsonFiles, defName: string, only: readonly string[]) =>
  only.some((id) => Object.keys(defs).some((path) => path.endsWith(`/${id}/${defName}`)))

/**
 * ゲームデータを読む。only を渡すと、そのシナリオだけを読む（執筆中の他の物語に左右されずに検査できる）。
 * 道中イベントは、only にイベントのIDが1つも無ければすべて読む（実際の1周と同じ長さで遊ぶため）。
 * イベントのIDがあれば、そのイベントだけを読む。
 */
export function loadGameData(only?: readonly string[]): GameData {
  const onlyEvents = only && namesAny(eventFiles, 'event.json', only) ? only : undefined
  return buildGameData({
    world,
    items,
    systems: sortedValues(systemFiles),
    shared: sortedValues(sharedFiles),
    scenarios: stories(scenarioFiles, scenarioSceneFiles, 'scenario.json', only),
    events: stories(eventFiles, eventSceneFiles, 'event.json', onlyEvents),
  })
}
