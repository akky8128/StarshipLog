/** 画面での星系の呼び名。「太陽系」のように「系」で終わる名前には「星系」を足さない */
export function systemLabel(name: string): string {
  return name.endsWith('系') ? name : `${name}星系`
}
