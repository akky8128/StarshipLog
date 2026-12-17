import items from './json/items.json'
import world from './json/world.json'
import { buildGameData, type RawStory } from './load'
import type { GameData } from './schema'

type JsonFiles = Record<string, { default: unknown }>

const areaFiles: JsonFiles = import.meta.glob('./json/areas/*.json', { eager: true })
const sharedFiles: JsonFiles = import.meta.glob('./json/shared/*.json', { eager: true })
const storyFiles: JsonFiles = import.meta.glob('./json/stories/*/story.json', { eager: true })
const storySceneFiles: JsonFiles = import.meta.glob('./json/stories/*/scenes*.json', { eager: true })
const storyAreaFiles: JsonFiles = import.meta.glob('./json/stories/*/area*.json', { eager: true })

function sortedValues(files: JsonFiles, filter: (path: string) => boolean = () => true): unknown[] {
  return Object.keys(files)
    .filter(filter)
    .sort()
    .map((k) => (files[k] as { default: unknown }).default)
}

function stories(only?: readonly string[]): RawStory[] {
  return Object.keys(storyFiles)
    .filter((path) => !only || only.some((id) => path.includes(`/stories/${id}/`)))
    .sort()
    .map((path) => {
      const dir = path.replace(/story\.json$/, '')
      return {
        story: (storyFiles[path] as { default: unknown }).default,
        scenes: sortedValues(storySceneFiles, (p) => p.startsWith(dir)),
        areas: sortedValues(storyAreaFiles, (p) => p.startsWith(dir)),
      }
    })
}

/** ゲームデータを読む。only を渡すと、その物語だけを読む（執筆中の他の物語に左右されない） */
export function loadGameData(only?: readonly string[]): GameData {
  return buildGameData({
    world,
    items,
    areas: sortedValues(areaFiles),
    shared: sortedValues(sharedFiles),
    stories: stories(only),
  })
}
