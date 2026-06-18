/**
 * 前端 ESLint 9 flat config。
 *
 * :Project: adaptive-edu
 * :File: eslint.config.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import js from '@eslint/js'
import {
  defineConfigWithVueTs,
  vueTsConfigs,
} from '@vue/eslint-config-typescript'
import vue from 'eslint-plugin-vue'
import globals from 'globals'

export default defineConfigWithVueTs(
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'coverage/**',
      'stats.html',
      'playwright-report/**',
      'test-results/**'
    ]
  },
  js.configs.recommended,
  ...vue.configs['flat/recommended'],
  vueTsConfigs.recommended,
  {
    linterOptions: {
      reportUnusedDisableDirectives: 'error'
    }
  },
  {
    files: ['src/**/*.{ts,vue}', 'vite.config.ts'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.es2021,
        console: 'readonly'
      },
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module'
      }
    },
    rules: {
      // 仓库硬约束：新代码禁止 var，减少函数作用域提升带来的隐性状态问题。
      'no-var': 'error',
      // 仓库硬约束：P2 会迁移剩余 JS，新 TS 代码不得用 any 掩盖接口和状态机问题。
      '@typescript-eslint/no-explicit-any': 'error',
      // 下划线前缀表达“为了签名兼容保留但当前不读取”，避免无意义删除事件形参。
      '@typescript-eslint/no-unused-vars': ['error', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_'
      }],
      // P8-2：ECharts 必须走 echarts/core 按需注册，包根入口会重新拉入全量运行时。
      'no-restricted-imports': ['error', {
        paths: [{
          name: 'echarts',
          message: 'ECharts 请从 echarts/core 及按需子模块导入，并在 useEChart.ts 注册所需模块。'
        }],
        patterns: ['echarts/dist/*']
      }],
      // 当前已有页面以 *View.vue 命名，少量通用组件名由业务上下文保证语义，避免机械重命名制造噪音。
      'vue/multi-word-component-names': [
        'error',
        {
          ignores: ['App']
        }
      ],
      // AI 输出和富文本展示会使用受控 v-html，安全收口由 P3-6 markdown sanitize 审计负责。
      'vue/no-v-html': 'off',
      // P0 只建立质量门禁，不做全仓模板排版重排；格式类规则后续可在独立格式化任务中收紧。
      'vue/max-attributes-per-line': 'off',
      'vue/singleline-html-element-content-newline': 'off',
      'vue/multiline-html-element-content-newline': 'off',
      'vue/html-self-closing': 'off',
      'vue/html-indent': 'off',
      'vue/html-closing-bracket-newline': 'off',
      'vue/first-attribute-linebreak': 'off',
      'vue/attributes-order': 'off',
      'vue/attribute-hyphenation': 'off',
      // 现有 SFC 仍有普通 <script>，P2 的 JS→TS 批次负责统一 lang="ts"。
      'vue/block-lang': 'off',
      // 现有组件大量通过运行态默认值表达可选 prop，P0 不做语义改造。
      'vue/require-default-prop': 'off',
      'vue/no-required-prop-with-default': 'off'
    }
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.browser,
        ...globals.es2021
      }
    },
    rules: {
      // Node 巡检脚本允许直接输出运行结果，前端业务代码仍避免散落 console。
      'no-console': 'off',
      'no-var': 'error'
    }
  }
)
