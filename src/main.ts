import './style.css'
import './mobile.css'
import { loadGameData } from './data/index'
import { startApp } from './ui/app'
import { createSafeStore } from './ui/storage'

const root = document.getElementById('app')

if (root) {
  try {
    startApp(root, loadGameData(), createSafeStore())
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : '不明なエラー'
    const box = document.createElement('pre')
    box.className = 'fatal'
    box.textContent = `ゲームデータを読み込めませんでした。\n\n${message}`
    root.replaceChildren(box)
  }
}
