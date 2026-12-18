import type { GameData } from '../data/schema'
import { addItem, addStat, applyEffects, restMode } from './effects'
import type { RunState } from './state'

export const FUEL_PRODUCT = 'fuel'
export const OXYGEN_PRODUCT = 'oxygen'

export interface Product {
  readonly id: string
  readonly name: string
  readonly desc: string
  readonly price: number
  readonly canBuy: boolean
  readonly reason: string | null
}

function supply(state: RunState, id: string, name: string, desc: string, price: number, full: boolean): Product {
  const poor = state.stats.money < price
  return { id, name, desc, price, canBuy: !full && !poor, reason: full ? '満タン' : poor ? 'お金が足りない' : null }
}

/** 燃料1回分の値段 */
export function fuelPrice(state: RunState): number {
  return state.setup.fuelPrice
}

export function shopProducts(state: RunState, data: GameData): Product[] {
  const node = state.setup.route.nodes.find((n) => n.id === state.node)
  const place = node ? data.places[node.place] : undefined
  const { fuel, oxygen } = data.world.products
  return (place?.shop ?? []).map((id) => {
    if (id === FUEL_PRODUCT) {
      return supply(state, id, fuel.name, fuel.desc, fuelPrice(state), state.stats.fuel >= state.stats.maxFuel)
    }
    if (id === OXYGEN_PRODUCT) {
      return supply(state, id, oxygen.name, oxygen.desc, oxygen.price, state.stats.oxygen >= state.stats.maxOxygen)
    }
    const item = data.items[id]
    const price = item?.price ?? 0
    const owned = item?.kind !== 'consumable' && (state.items[id] ?? 0) > 0
    const poor = state.stats.money < price
    return {
      id,
      name: item?.name ?? id,
      desc: item?.desc ?? '',
      price,
      canBuy: !owned && !poor && item !== undefined,
      reason: owned ? '持っている' : poor ? 'お金が足りない' : null,
    }
  })
}

export function buy(state: RunState, productId: string, data: GameData): RunState {
  if (state.mode.kind !== 'shop') return state
  const product = shopProducts(state, data).find((p) => p.id === productId)
  if (!product || !product.canBuy) return state
  const paid = { ...addStat(state, 'money', -product.price), message: `${product.name}を買った。` }
  if (productId === FUEL_PRODUCT) return addStat(paid, 'fuel', data.world.products.fuel.amount)
  if (productId === OXYGEN_PRODUCT) return addStat(paid, 'oxygen', data.world.products.oxygen.amount)
  return addItem(paid, productId, 1)
}

export function closeShop(state: RunState): RunState {
  return state.mode.kind === 'shop' ? { ...state, mode: restMode(state) } : state
}

/** 消耗品を使う（地上か宇宙で、場面の途中でないとき） */
export function useItem(state: RunState, itemId: string, data: GameData): RunState {
  const item = data.items[itemId]
  const free = state.mode.kind === 'explore' || state.mode.kind === 'route'
  if (!free || !item || item.kind !== 'consumable') return state
  if ((state.items[itemId] ?? 0) <= 0) return state
  const used = applyEffects(addItem(state, itemId, -1), item.use, data)
  return { ...used, message: `${item.name}を使った。` }
}
