import { PLAYER_OUTFITS, type Outfit } from '../data/schema'
import type { Dir } from '../engine/state'
import { animate } from './art/animate'
import type { Step } from './art/figures'
import { createPainter, fitScale } from './art/paint'
import { drawPlayer } from './art/people'
import type { UiContext } from './appState'
import { button, h, windowBox } from './dom'

/** 主人公の服装の名前と、一行の説明 */
export const OUTFIT_NAMES: Readonly<Record<(typeof PLAYER_OUTFITS)[number], readonly [string, string]>> = {
  suit: ['宇宙服', 'どこへ降りても困らない、いつもの船外服。'],
  overalls: ['作業着', '油じみのついた、丈夫なつなぎ。'],
  jacket: ['フライトジャケット', '襟に毛のついた、飛ぶ人の上着。'],
  coat: ['コート', '長い旅の埃をかぶった、裾の長い上着。'],
}

/** 選ぶ時の見本では、くるりと回って4つの向きを見せる */
const TURN: readonly Dir[] = ['down', 'right', 'up', 'left']
const PREVIEW_MAX = 72

function previewCanvas(outfit: Outfit): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.className = 'outfit-art'
  canvas.setAttribute('aria-hidden', 'true')
  const scale = fitScale(PREVIEW_MAX, 12)
  return animate(canvas, (frame) => {
    const p = createPainter(12, 12, scale, canvas)
    drawPlayer(p, 0, 0, outfit, TURN[Math.floor(frame / 4) % TURN.length] ?? 'down', (frame % 2) as Step)
  })
}

/** 名前を決めた後に、主人公の服装を選ぶ。選ぶとすぐ職業の発表へ進む */
export function renderOutfit(ctx: UiContext): HTMLElement {
  const current = ctx.state.pending?.outfit ?? 'suit'
  return h(
    'div',
    { class: 'screen outfit-screen' },
    windowBox(
      'outfit-box',
      h('h2', {}, '旅の服装を選んでください'),
      h(
        'div',
        { class: 'outfit-list' },
        PLAYER_OUTFITS.map((outfit) => {
          const [name, desc] = OUTFIT_NAMES[outfit]
          const chosen = outfit === current
          const option = button(
            h('span', { class: 'outfit-inner' }, previewCanvas(outfit), h('span', { class: 'item-name' }, name), h('span', { class: 'list-desc' }, desc)),
            () => ctx.actions.pickOutfit(outfit),
            { class: `btn outfit-option${chosen ? ' chosen' : ''}` },
          )
          option.setAttribute('aria-pressed', String(chosen))
          if (chosen) option.dataset['autofocus'] = ''
          return option
        }),
      ),
      h('div', { class: 'row' }, button('名前を決め直す', () => ctx.actions.goto('name'), { class: 'btn choice' })),
    ),
  )
}
