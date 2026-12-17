import { h } from './dom'

/** スマホの縦画面とみなす幅（style.css の同じ値と揃える） */
export const COMPACT_QUERY = '(max-width: 600px)'

/** スマホの縦画面の配置か */
export function isCompact(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(COMPACT_QUERY).matches
}

/** キーボードとタッチで違う案内。どちらを出すかは CSS（指で操作する画面か）で決める */
export function byInput(keys: string, touch: string): HTMLSpanElement {
  return h('span', {}, h('span', { class: 'for-keys' }, keys), h('span', { class: 'for-touch' }, touch))
}
