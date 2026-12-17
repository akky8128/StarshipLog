import type { KeyValueStore } from '../engine/save'

export interface SafeStore extends KeyValueStore {
  /** ブラウザに保存できない状態か（プライベートモードや容量不足など） */
  readonly unavailable: () => boolean
}

function openLocalStorage(): Storage | null {
  try {
    const probe = '__space_text_rpg_probe__'
    window.localStorage.setItem(probe, probe)
    window.localStorage.removeItem(probe)
    return window.localStorage
  } catch {
    return null
  }
}

/**
 * localStorage を包む。この回に書いた値（消した印の null も含む）は手元のメモリを正とし、
 * localStorage への書き込みが失敗しても、古い値が読み戻されないようにする。
 */
export function createSafeStore(): SafeStore {
  const written = new Map<string, string | null>()
  const local = openLocalStorage()
  let failed = local === null

  const tryLocal = (fn: (storage: Storage) => void): void => {
    if (!local) return
    try {
      fn(local)
    } catch {
      failed = true
    }
  }

  return {
    unavailable: () => failed,
    getItem(key) {
      if (written.has(key)) return written.get(key) ?? null
      if (!local) return null
      try {
        return local.getItem(key)
      } catch {
        failed = true
        return null
      }
    },
    setItem(key, value) {
      written.set(key, value)
      tryLocal((storage) => storage.setItem(key, value))
    },
    removeItem(key) {
      written.set(key, null)
      tryLocal((storage) => storage.removeItem(key))
    },
  }
}
