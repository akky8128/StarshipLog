import type { SiteIcon } from '../../data/schema'
import { shade, type Painter } from './paint'

// 地図に置く物の絵（12×12ドット）。物語の場面・イベントの場所・調べられる物に使う。

export type Draw = (p: Painter, x: number, y: number, frame: number) => void

const WOOD = '#a8743e'
const STONE = '#8a8a8a'
const METAL = '#9aa4b0'
const GLASS = '#9ee8ff'
const LEAF = '#5aa85a'

export const crate: Draw = (p, x, y) => {
  p.rect(x + 2, y + 3, 8, 8, WOOD)
  p.rect(x + 2, y + 3, 8, 1, shade(WOOD, 1.3))
  p.rect(x + 2, y + 10, 8, 1, shade(WOOD, 0.5))
  for (let i = 0; i < 8; i++) p.put(x + 2 + i, y + 3 + i, shade(WOOD, 0.6))
}

const locker: Draw = (p, x, y) => {
  p.rect(x + 3, y + 1, 6, 10, '#6f7d92')
  p.rect(x + 3, y + 1, 6, 1, '#b8c4d6')
  ;[3, 5, 7].forEach((sy) => p.rect(x + 4, y + sy, 4, 1, '#3a4252'))
  p.put(x + 7, y + 9, '#ffd84a')
}

const board: Draw = (p, x, y) => {
  p.rect(x + 2, y + 8, 1, 4, '#5a3a28')
  p.rect(x + 9, y + 8, 1, 4, '#5a3a28')
  p.rect(x + 1, y + 2, 10, 7, '#8a5a3a')
  p.rect(x + 2, y + 3, 3, 3, '#f4f1e8')
  p.rect(x + 6, y + 3, 4, 2, '#ffe070')
  p.rect(x + 6, y + 6, 3, 2, '#f4f1e8')
}

const terminal: Draw = (p, x, y, frame) => {
  p.rect(x + 2, y + 4, 8, 7, '#3a4252')
  p.rect(x + 3, y + 5, 6, 3, frame % 2 === 0 ? '#60e0ff' : '#3aa0c0')
  p.rect(x + 3, y + 9, 1, 1, '#e0503a')
  p.rect(x + 5, y + 9, 1, 1, '#ffe070')
}

const windowPane: Draw = (p, x, y) => {
  p.rect(x + 1, y + 1, 10, 9, '#8fa3b3')
  p.rect(x + 2, y + 2, 8, 7, '#0a0e1a')
  p.put(x + 4, y + 4, '#ffffff')
  p.put(x + 8, y + 3, '#7080a0')
  p.put(x + 6, y + 7, '#c8d4ff')
}

const monument: Draw = (p, x, y) => {
  p.rect(x + 3, y + 1, 6, 10, STONE)
  p.rect(x + 3, y + 1, 6, 1, '#c0c0c0')
  ;[3, 5, 7].forEach((sy) => p.rect(x + 4, y + sy, 4, 1, '#5a5a5a'))
  p.rect(x + 2, y + 10, 8, 2, '#5a5a5a')
}

const capsule: Draw = (p, x, y) => {
  p.rect(x + 2, y + 1, 8, 10, '#b8c4d6')
  p.rect(x + 3, y + 2, 6, 7, GLASS)
  p.rect(x + 4, y + 3, 1, 4, '#ffffff')
  p.rect(x + 2, y + 10, 8, 1, '#6f7d92')
}

const flowerColors = ['#ff7a9a', '#ffe070', '#c0a0ff']

const garden: Draw = (p, x, y, frame) => {
  p.rect(x + 1, y + 9, 10, 3, '#4a7a3a')
  ;[2, 5, 8].forEach((sx, i) => {
    p.rect(x + sx + 1, y + 5, 1, 4, LEAF)
    const sway = (frame + i) % 2
    p.rect(x + sx + sway, y + 3, 3, 2, flowerColors[i] as string)
    p.put(x + sx + 1 + sway, y + 3, '#fff8d0')
  })
}

const greenhouse: Draw = (p, x, y) => {
  p.rect(x + 1, y + 4, 10, 7, shade(GLASS, 0.7))
  p.rect(x + 2, y + 2, 8, 2, shade(GLASS, 0.7))
  p.rect(x + 4, y + 1, 4, 1, shade(GLASS, 0.7))
  ;[1, 4, 7, 10].forEach((sx) => p.rect(x + sx, y + 4, 1, 7, METAL))
  p.rect(x + 1, y + 4, 10, 1, METAL)
  p.rect(x + 3, y + 7, 2, 3, LEAF)
  p.rect(x + 7, y + 6, 2, 4, LEAF)
  p.rect(x + 1, y + 11, 10, 1, '#5a5a5a')
}

const field: Draw = (p, x, y, frame) => {
  p.rect(x, y + 4, 12, 8, '#6a4a2a')
  ;[5, 8, 11].forEach((sy) => p.rect(x, y + sy, 12, 1, '#4a321c'))
  ;[1, 4, 7, 10].forEach((sx, i) => {
    p.rect(x + sx, y + 3 + ((frame + i) % 2), 1, 2, LEAF)
    p.rect(x + sx, y + 6, 1, 2, LEAF)
  })
}

const rocks: Draw = (p, x, y) => {
  p.rect(x + 1, y + 6, 6, 5, '#7a6a5a')
  p.rect(x + 2, y + 5, 4, 1, '#7a6a5a')
  p.rect(x + 2, y + 6, 2, 1, '#a89888')
  p.rect(x + 6, y + 3, 5, 8, '#8a7a6a')
  p.rect(x + 7, y + 2, 3, 1, '#8a7a6a')
  p.rect(x + 7, y + 3, 2, 1, '#b8a898')
  p.rect(x + 1, y + 11, 10, 1, '#4a3a2a')
}

const tower: Draw = (p, x, y, frame) => {
  p.rect(x + 4, y + 3, 4, 9, METAL)
  p.rect(x + 3, y + 10, 6, 2, '#6f7d92')
  p.rect(x + 5, y + 5, 2, 1, '#3a4252')
  p.rect(x + 5, y + 8, 2, 1, '#3a4252')
  p.rect(x + 3, y + 2, 6, 1, '#6f7d92')
  p.rect(x + 5, y, 2, 2, frame % 2 === 0 ? '#ff6b5e' : '#7a2a2a')
}

const books: Draw = (p, x, y) => {
  p.rect(x + 1, y + 1, 10, 11, '#5a3a28')
  const spines = ['#c04a3a', '#3a6ea8', '#e0b040', '#4a8a5a', '#8a6aa8']
  ;[2, 6].forEach((sy, row) => {
    p.rect(x + 2, y + sy, 8, 3, '#2a1a12')
    spines.slice(row, row + 4).forEach((color, i) => p.rect(x + 2 + i * 2, y + sy, 1, 3, color))
  })
  p.rect(x + 2, y + 10, 8, 1, '#2a1a12')
}

const house: Draw = (p, x, y, frame) => {
  p.rect(x + 2, y + 5, 8, 7, '#c8a878')
  for (let i = 0; i < 5; i++) p.rect(x + 1 + i, y + 5 - i, 10 - i * 2, 1, '#a04a3a')
  p.rect(x + 5, y + 8, 2, 4, '#5a3a28')
  p.rect(x + 3, y + 7, 1, 2, frame % 3 === 0 ? '#ffd860' : '#ffe9a0')
  p.rect(x + 8, y + 7, 1, 2, '#ffe9a0')
}

const gift: Draw = (p, x, y) => {
  p.rect(x + 2, y + 5, 8, 6, '#e05a7a')
  p.rect(x + 1, y + 4, 10, 2, '#f07a9a')
  p.rect(x + 5, y + 4, 2, 7, '#ffe070')
  p.rect(x + 3, y + 2, 2, 2, '#ffe070')
  p.rect(x + 7, y + 2, 2, 2, '#ffe070')
}

const stage: Draw = (p, x, y, frame) => {
  p.rect(x + 1, y + 9, 10, 3, '#6a3a5a')
  p.rect(x + 1, y + 9, 10, 1, '#9a5a8a')
  // 音符
  const lift = frame % 2
  p.rect(x + 6, y + 2 - lift, 1, 5, '#ffe070')
  p.rect(x + 4, y + 6 - lift, 3, 2, '#ffe070')
  p.rect(x + 7, y + 2 - lift, 2, 1, '#ffe070')
}

const gate: Draw = (p, x, y) => {
  p.rect(x + 1, y + 3, 2, 9, STONE)
  p.rect(x + 9, y + 3, 2, 9, STONE)
  p.rect(x, y + 1, 12, 2, '#a0a0a0')
  p.rect(x + 1, y + 3, 10, 1, '#5a5a5a')
}

const mailbox: Draw = (p, x, y) => {
  p.rect(x + 5, y + 6, 2, 6, '#5a3a28')
  p.rect(x + 2, y + 2, 8, 5, '#3a6ea8')
  p.rect(x + 2, y + 2, 8, 1, '#5a8ec8')
  p.rect(x + 3, y + 4, 4, 1, '#1a2a48')
  p.rect(x + 9, y + 1, 1, 3, '#e0503a')
}

const telescope: Draw = (p, x, y) => {
  p.rect(x + 3, y + 8, 1, 4, METAL)
  p.rect(x + 8, y + 8, 1, 4, METAL)
  p.rect(x + 5, y + 7, 2, 5, METAL)
  for (let i = 0; i < 6; i++) p.rect(x + 2 + i, y + 7 - i, 3, 2, '#c8d0da')
  p.rect(x + 8, y + 1, 2, 2, GLASS)
}

const lighthouse: Draw = (p, x, y, frame) => {
  p.rect(x + 4, y + 4, 4, 8, '#f4f1e8')
  p.rect(x + 4, y + 6, 4, 1, '#c04a3a')
  p.rect(x + 4, y + 9, 4, 1, '#c04a3a')
  p.rect(x + 3, y + 3, 6, 1, '#3a4252')
  p.rect(x + 4, y + 1, 4, 2, frame % 2 === 0 ? '#fff4a0' : '#c8a040')
  if (frame % 2 === 0) {
    p.rect(x, y + 1, 4, 1, 'rgba(255,244,160,0.6)')
    p.rect(x + 8, y + 2, 4, 1, 'rgba(255,244,160,0.6)')
  }
}

const cargo: Draw = (p, x, y, frame) => {
  crate(p, x - 1, y + 1, frame)
  p.rect(x + 7, y + 6, 5, 5, '#6a7a8a')
  p.rect(x + 7, y + 6, 5, 1, '#8a9aaa')
  p.rect(x + 9, y + 8, 1, 1, '#ffe070')
}

const signal: Draw = (p, x, y, frame) => {
  p.rect(x + 5, y + 4, 2, 8, METAL)
  p.rect(x + 3, y + 11, 6, 1, '#6f7d92')
  p.rect(x + 4, y + 3, 4, 1, METAL)
  p.put(x + 5, y + 2, '#60e0ff')
  const wave = frame % 2 === 0 ? '#60e0ff' : '#2a6a80'
  p.rect(x + 2, y + 1, 1, 3, wave)
  p.rect(x + 9, y + 1, 1, 3, wave)
  p.rect(x, y, 1, 5, shade(wave, 0.7))
  p.rect(x + 11, y, 1, 5, shade(wave, 0.7))
}

const rover: Draw = (p, x, y) => {
  p.rect(x + 1, y + 5, 10, 4, '#d0b060')
  p.rect(x + 3, y + 3, 5, 2, '#d0b060')
  p.rect(x + 4, y + 3, 3, 2, GLASS)
  ;[1, 5, 9].forEach((sx) => p.rect(x + sx, y + 9, 2, 2, '#2a2a2a'))
  p.rect(x + 9, y + 2, 1, 3, METAL)
}

const plate: Draw = (p, x, y) => {
  p.rect(x + 5, y + 7, 2, 5, '#5a5a5a')
  p.rect(x + 1, y + 2, 10, 6, '#b8a060')
  p.rect(x + 1, y + 2, 10, 1, '#e0c880')
  p.rect(x + 3, y + 4, 6, 1, '#6a5a30')
  p.rect(x + 3, y + 6, 4, 1, '#6a5a30')
}

const sign: Draw = (p, x, y) => {
  p.rect(x + 5, y + 2, 2, 10, '#5a3a28')
  p.rect(x + 1, y + 3, 9, 3, WOOD)
  p.put(x + 10, y + 4, WOOD)
  p.rect(x + 2, y + 7, 9, 3, shade(WOOD, 0.85))
  p.put(x + 1, y + 8, shade(WOOD, 0.85))
}

const pad: Draw = (p, x, y, frame) => {
  p.rect(x + 1, y + 3, 10, 7, '#4a5260')
  p.rect(x + 2, y + 2, 8, 9, '#4a5260')
  p.rect(x + 4, y + 4, 1, 5, '#ffe070')
  p.rect(x + 7, y + 4, 1, 5, '#ffe070')
  p.rect(x + 4, y + 6, 4, 1, '#ffe070')
  const on = frame % 2 === 0 ? '#60ff90' : '#2a6a40'
  ;[
    [1, 3],
    [10, 3],
    [1, 9],
    [10, 9],
  ].forEach(([sx, sy]) => p.put(x + (sx as number), y + (sy as number), on))
}

export const ICON_ART: Readonly<Record<SiteIcon, Draw>> = {
  monument,
  garden,
  greenhouse,
  field,
  rocks,
  window: windowPane,
  tower,
  books,
  house,
  gift,
  stage,
  gate,
  mailbox,
  telescope,
  lighthouse,
  cargo,
  signal,
  terminal,
  locker,
  board,
  capsule,
  rover,
  plate,
  sign,
  pad,
}

/** 物語の場所の上に浮かぶ、光る「！」。2コマで上下に揺れる */
export function drawSiteMark(p: Painter, x: number, y: number, frame: number): void {
  const top = y - 8 + (frame % 2)
  const fill = frame % 2 === 0 ? '#ffe070' : '#fff4b0'
  p.rect(x + 3, top, 6, 7, '#2a1a10')
  p.rect(x + 4, top + 1, 4, 5, fill)
  p.rect(x + 5, top + 6, 2, 1, '#2a1a10')
  p.rect(x + 5, top + 1, 2, 3, '#c03a20')
  p.rect(x + 5, top + 5, 2, 1, '#c03a20')
}

/** 物語の場所の床を、ほのかに光らせる */
export function drawSiteGlow(p: Painter, x: number, y: number, frame: number, size: number): void {
  const glow = frame % 2 === 0 ? 'rgba(255,224,112,0.28)' : 'rgba(255,224,112,0.14)'
  p.rect(x, y, size, size, glow)
}
