import { currentScene } from '../engine/scene'
import { cabinCanvas } from './art/pictures'
import { shopProducts } from '../engine/shop'
import type { Page } from '../engine/text'
import type { RunState } from '../engine/state'
import type { UiContext } from './app'
import { button, h, windowBox } from './dom'
import { byInput } from './device'
import { pagerDone } from './pager'

export function overlay(className: string, ...children: (HTMLElement | null)[]): HTMLElement {
  return h('div', { class: `overlay ${className}`, attrs: { role: 'dialog', 'aria-modal': 'true' } }, windowBox('dialog', ...children))
}

/** めくった分のページ。最後のページは1文字ずつ出す。クリックで先へ進む。 */
export function renderPagesBox(ctx: UiContext, pages: readonly Page[]): HTMLElement {
  const { page, typed } = ctx.state
  const shown = pages.slice(0, page + 1)
  const more = page < pages.length - 1
  const box = h(
    'div',
    { class: 'pages', attrs: { 'aria-live': 'polite' }, onClick: () => ctx.actions.advance() },
    shown.map((p, i) => {
      const last = i === shown.length - 1
      const text = h('span', { class: 'page-text' }, last && !typed ? '' : p.text)
      if (last && !typed) text.setAttribute('data-typing', p.text)
      return h(
        'p',
        { class: last ? 'page current' : 'page' },
        p.who ? h('span', { class: 'who' }, p.who) : null,
        text,
      )
    }),
    typed && more ? h('span', { class: 'next-mark', attrs: { 'aria-hidden': 'true' } }, '▼') : null,
  )
  // 長い場面でも、いま読んでいるページが見えるようにする
  requestAnimationFrame(() => {
    box.scrollTop = box.scrollHeight
  })
  return box
}

export function renderScene(ctx: UiContext, run: RunState): HTMLElement {
  const view = currentScene(run, ctx.data)
  if (!view) {
    return overlay(
      'scene',
      h('p', {}, '（場面が見つかりません。データが更新された可能性があります）'),
      button('タイトルへ', () => ctx.actions.backToTitle(), { class: 'btn choice' }),
    )
  }
  const done = pagerDone(ctx.state, view.pages.length)
  return overlay(
    'scene',
    run.landed ? null : cabinCanvas(run, ctx.data),
    renderPagesBox(ctx, view.pages),
    done
      ? h(
          'div',
          { class: 'choices scene-choices' },
          view.choices.map((c, i) =>
            button(`${i + 1}. ${c.label}`, () => ctx.actions.dispatch({ type: 'choose', index: c.index }), {
              class: c.locked ? 'btn choice locked' : 'btn choice',
              disabled: c.locked,
            }),
          ),
        )
      : h('p', { class: 'hint read-hint' }, byInput('クリック・Enter で進む', 'タップで進む')),
  )
}

export function renderShop(ctx: UiContext, run: RunState): HTMLElement {
  const products = shopProducts(run, ctx.data)
  const s = run.stats
  return overlay(
    'shop',
    h('h2', {}, `店　（お金：${s.money}）`),
    h('p', { class: 'hint' }, `HP ${s.hp}/${s.maxHp}　酸素 ${s.oxygen}/${s.maxOxygen}　燃料 ${s.fuel}/${s.maxFuel}`),
    h(
      'ul',
      { class: 'list' },
      products.map((p) =>
        h(
          'li',
          {},
          h('div', { class: 'list-main' }, h('span', { class: 'item-name' }, p.name), h('span', { class: 'price' }, `${p.price}`)),
          h('div', { class: 'list-desc' }, p.desc),
          button(p.reason ?? '買う', () => ctx.actions.dispatch({ type: 'buy', product: p.id }), { class: 'btn small', disabled: !p.canBuy }),
        ),
      ),
    ),
    button('店を出る', () => ctx.actions.dispatch({ type: 'close' }), { class: 'btn choice' }),
  )
}

export function renderInventory(ctx: UiContext, run: RunState): HTMLElement {
  // 使って数が変わっても並びが動かないよう、道具データの順に並べる
  const order = Object.keys(ctx.data.items)
  const entries = Object.entries(run.items)
    .filter(([, n]) => n > 0)
    .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
  const scenario = ctx.data.scenarios[run.setup.scenario]
  const job = ctx.data.world.jobs.find((j) => j.id === run.setup.job)
  return overlay(
    'inventory',
    h('h2', {}, '持ち物'),
    entries.length === 0
      ? h('p', {}, '何も持っていない。')
      : h(
          'ul',
          { class: 'list' },
          entries.map(([id, n]) => {
            const item = ctx.data.items[id]
            return h(
              'li',
              {},
              h('div', { class: 'list-main' }, h('span', { class: 'item-name' }, item?.name ?? id), h('span', { class: 'price' }, `×${n}`)),
              h('div', { class: 'list-desc' }, item?.desc ?? ''),
              item?.kind === 'consumable' ? button('使う', () => ctx.actions.dispatch({ type: 'use', item: id }), { class: 'btn small' }) : null,
            )
          }),
        ),
    h('p', { class: 'hint' }, `依頼：${scenario?.name ?? ''}　／　職業：${job?.name ?? ''}　／　船：${run.setup.shipName}`),
    button('閉じる', () => ctx.actions.toggleInventory(false), { class: 'btn choice' }),
  )
}

