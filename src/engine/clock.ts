import type { Travel } from '../data/schemaWorld'

export const DAYS_PER_YEAR = 365.25
const DAYS_PER_MONTH = DAYS_PER_YEAR / 12
/** これより短い間は日数で書く */
const SHORT_DAYS = 60

/** 日数を「3年2か月」「45日」のように書く */
export function formatDays(days: number): string {
  if (days < SHORT_DAYS) return `${Math.max(0, Math.round(days))}日`
  const years = Math.floor(days / DAYS_PER_YEAR)
  const months = Math.floor((days - years * DAYS_PER_YEAR) / DAYS_PER_MONTH)
  if (years === 0) return `${months}か月`
  return months === 0 ? `${years}年` : `${years}年${months}か月`
}

export function yearsOf(days: number): number {
  return Math.floor(days / DAYS_PER_YEAR)
}

/** 光の速さに近い速度で動く船の中で、時間がどれだけゆっくり進むか（ローレンツ因子） */
export function lorentz(speed: number): number {
  return 1 / Math.sqrt(1 - speed * speed)
}

export interface JumpTime {
  readonly homeDays: number
  readonly shipDays: number
}

/** 星系の間を渡る時間。故郷では距離÷速さ＋加減速、船の中ではそれをローレンツ因子で割った時間が過ぎる。 */
export function jumpTime(ly: number, travel: Travel): JumpTime {
  const homeDays = Math.round((ly / travel.speed + travel.accelYears) * DAYS_PER_YEAR)
  return { homeDays, shipDays: Math.round(homeDays / lorentz(travel.speed)) }
}
