import { z } from 'zod'
import {
  AreaSchema,
  ItemSchema,
  SceneSchema,
  StorySchema,
  WorldSchema,
  type Ending,
  type GameData,
  type GameEvent,
  type Scene,
  type Story,
} from './schema'

export interface RawStory {
  readonly story: unknown
  readonly scenes: readonly unknown[]
  /** その物語だけで使う地図（始まりの場所など） */
  readonly areas: readonly unknown[]
}

export interface RawGameData {
  readonly world: unknown
  readonly items: unknown
  readonly areas: readonly unknown[]
  /** どの物語でも使う場面（漂流、着陸時の出来事など） */
  readonly shared: readonly unknown[]
  readonly stories: readonly RawStory[]
}

function byId<T extends { id: string }>(list: readonly T[], label: string): Record<string, T> {
  const result: Record<string, T> = {}
  list.forEach((entry) => {
    if (result[entry.id]) throw new Error(`${label}のIDが重複しています: ${entry.id}`)
    result[entry.id] = entry
  })
  return result
}

function parse<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const result = schema.safeParse(value)
  if (!result.success) {
    throw new Error(`${label}の形式が正しくありません:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}

function parseScenes(files: readonly unknown[], label: string): Scene[] {
  return files.flatMap((file, i) => parse(z.array(SceneSchema), file, `${label}の場面ファイル${i + 1}`))
}

/** 物語の場面は「物語のID_」で始める（どの物語の場面かを見分けるため） */
function storyScenes(raw: RawStory, story: Story): Scene[] {
  const scenes = parseScenes(raw.scenes, `物語 ${story.id}`)
  const stray = scenes.find((s) => !s.id.startsWith(`${story.id}_`))
  if (stray) throw new Error(`物語 ${story.id} の場面 ${stray.id} は「${story.id}_」で始めてください`)
  return scenes
}

/** 生のJSONを検証して、ゲームで使える形にまとめる */
export function buildGameData(raw: RawGameData): GameData {
  const world = parse(WorldSchema, raw.world, '世界設定')
  const stories = raw.stories.map((s, i) => ({ raw: s, story: parse(StorySchema, s.story, `物語${i + 1}`) }))
  const scenes: Scene[] = [...parseScenes(raw.shared, '共通'), ...stories.flatMap(({ raw: r, story }) => storyScenes(r, story))]
  const endings: Ending[] = [...world.endings, ...stories.flatMap(({ story }) => story.endings)]
  const events: Record<string, readonly GameEvent[]> = {}
  stories.forEach(({ story }) => {
    events[story.id] = [...story.events, ...world.events]
  })
  byId([...world.events, ...stories.flatMap(({ story }) => story.events)], '出来事')
  return {
    world,
    items: byId([...parse(z.array(ItemSchema), raw.items, '道具'), ...stories.flatMap(({ story }) => story.items ?? [])], '道具'),
    stories: byId(
      stories.map(({ story }) => story),
      '物語',
    ),
    scenes: byId(scenes, '場面'),
    areas: byId(
      [...raw.areas, ...raw.stories.flatMap((st) => st.areas)].map((a, i) => parse(AreaSchema, a, `地図${i + 1}`)),
      '地図',
    ),
    endings: byId(endings, '結末'),
    events,
  }
}
