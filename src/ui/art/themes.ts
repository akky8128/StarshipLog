/** 地上の地図の色合い。地図の theme ごとに決める。 */
export interface GroundTheme {
  readonly ground: string
  readonly speck: string
  readonly deco: string
  readonly mountain: string
  readonly sea: string
  readonly hazard: string
  readonly wall: string
  readonly floor: string
  readonly door: string
  /** 壁が金属の板か（船・駅）、岩か（惑星） */
  readonly metal: boolean
}

const METAL_FLOOR = '#2c3a47'

export const THEMES: Readonly<Record<string, GroundTheme>> = {
  rust: { ground: '#6e3a22', speck: '#8a4a2b', deco: '#d26a3b', mountain: '#c87f4f', sea: '#3f7a2a', hazard: '#7bd64b', wall: '#9a5a3a', floor: '#4a3a32', door: '#ffd84a', metal: false },
  ice: { ground: '#3e5f7a', speck: '#5f88a8', deco: '#cfe8ff', mountain: '#e8f6ff', sea: '#24508e', hazard: '#aee8ff', wall: '#8fb6d4', floor: '#34495c', door: '#ffd84a', metal: false },
  cloud: { ground: '#6d6690', speck: '#9b93b8', deco: '#d8d2f0', mountain: '#c9c3e6', sea: '#2e2b48', hazard: '#fff35c', wall: '#a9a2cc', floor: '#4a4566', door: '#ffd84a', metal: false },
  dead: { ground: '#363636', speck: '#4a4a4a', deco: '#6a6a6a', mountain: '#8a8a8a', sea: '#1e2a1e', hazard: '#9aff6a', wall: '#707070', floor: '#2c2c2c', door: '#ffd84a', metal: false },
  temple: { ground: '#40344e', speck: '#5a4a6a', deco: '#c8a8ff', mountain: '#8a74a8', sea: '#241c3a', hazard: '#ff7af0', wall: '#a88ad8', floor: '#3a2e48', door: '#ffd84a', metal: false },
  military: { ground: '#3a4030', speck: '#4c5440', deco: '#9aa86a', mountain: '#7a8458', sea: '#1c2420', hazard: '#ff6b5e', wall: '#8a9a5e', floor: METAL_FLOOR, door: '#ffd84a', metal: true },
  station: { ground: '#303a46', speck: '#3c4856', deco: '#8fb3d0', mountain: '#6a7c90', sea: '#14202c', hazard: '#ff6b5e', wall: '#7fa3c0', floor: METAL_FLOOR, door: '#ffd84a', metal: true },
  wreck: { ground: '#2e2a28', speck: '#3e3834', deco: '#7a6a5a', mountain: '#5a4e44', sea: '#14100e', hazard: '#ff8a3c', wall: '#7a6a5a', floor: '#33322f', door: '#e0b040', metal: true },
  ship: { ground: '#2a3440', speck: '#364250', deco: '#8fa3b3', mountain: '#5a6a7a', sea: '#10181e', hazard: '#ff6b5e', wall: '#8fa3b3', floor: '#3c4d5c', door: '#ffd84a', metal: true },
}

export function themeOf(name: string): GroundTheme {
  return THEMES[name] ?? (THEMES['station'] as GroundTheme)
}
