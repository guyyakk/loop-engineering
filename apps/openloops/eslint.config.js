// ESLint ของ OpenLoops — รัน: npm run lint (ไม่ยอมให้มีทั้ง error และ warning)
import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig([
  // ของที่ build ขึ้นมา และโค้ด Rust ของแอป Windows
  globalIgnores(['dist', 'dist-desktop', 'dev-dist', 'src-tauri']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended, reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser },
    rules: {
      // ตัด field ออกด้วย rest (`const { key: _key, ...stored } = row`) เป็นแบบที่ตั้งใจ และ tsc noUnusedLocals ก็ยอม
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
  {
    files: ['scripts/**/*.mjs', 'eslint.config.js'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    // service worker เสริมที่ vite-plugin-pwa import เข้าไปใน sw.js
    files: ['public/**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.serviceworker },
  },
])
