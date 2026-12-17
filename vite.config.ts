import { defineConfig } from 'vitest/config'

export default defineConfig({
  // 相対パスにして、GitHub Pages のどのリポジトリ名でも動くようにする
  base: './',
  // 物語のデータ（JSON）をすべて同梱するので、1ファイルが500KBを少し超える
  build: { chunkSizeWarningLimit: 800 },
  test: {
    environment: 'node',
    // archive/ の初版のテストは対象にしない
    include: ['tests/**/*.test.ts'],
    coverage: {
      include: ['src/**/*.ts'],
      exclude: ['src/main.ts', 'src/ui/**'],
    },
  },
})
