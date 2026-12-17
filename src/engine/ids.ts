import type { RunSetup } from './state'

/** 場面やIDに書いた {identity} などを、その周の抽選結果に置き換える */
export function resolveId(id: string, setup: Pick<RunSetup, 'picks'>): string {
  return id.replace(/\{([a-z]+)\}/g, (whole, key: string) => setup.picks[key] ?? whole)
}
