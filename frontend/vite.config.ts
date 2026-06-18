/// <reference types="vitest/config" />

import { defineConfig, loadEnv, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import { visualizer } from 'rollup-plugin-visualizer'

type SpaFallbackAsset = {
  type: 'asset'
  fileName: string
  source: string | Uint8Array
}

function isSpaFallbackAsset(asset: unknown): asset is SpaFallbackAsset {
  return (
    typeof asset === 'object'
    && asset !== null
    && 'type' in asset
    && 'fileName' in asset
    && (asset as { type: unknown }).type === 'asset'
    && (asset as { fileName: unknown }).fileName === 'index.html'
  )
}

/**
 * 统一清洗代理目标地址，避免拼接时出现尾部斜杠或空值。
 */
function normalizeProxyTarget(rawTarget: string | undefined, fallbackTarget: string): string {
  return (rawTarget?.trim() || fallbackTarget).replace(/\/+$/, '')
}

/**
 * Vite 配置文件
 * 自适应学习系统前端构建配置
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const developmentBackendTarget = normalizeProxyTarget(
    env.VITE_DEV_BACKEND_ORIGIN,
    'http://127.0.0.1:8000'
  )
  const developmentWebSocketTarget = developmentBackendTarget
    .replace(/^http:/, 'ws:')
    .replace(/^https:/, 'wss:')
  const developmentPort = Number(env.VITE_DEV_PORT || 3000)
  const shouldAnalyzeBundle = process.env.ANALYZE === '1' || process.env.ANALYZE === 'true'

  return {
    plugins: [
      vue(),
      shouldAnalyzeBundle
        ? visualizer({
          filename: 'stats.html',
          template: 'treemap',
          gzipSize: true,
          brotliSize: true
        })
        : null,
      /* 构建结束后生成 SPA fallback 文件，解决静态部署刷新 404 问题 */
      {
        name: 'spa-fallback',
        generateBundle(_options, bundle) {
          const indexAsset = Object.values(bundle).find(isSpaFallbackAsset)
          if (indexAsset?.type === 'asset') {
            // GitHub Pages 等服务：把 404 页面指向 SPA 入口。
            this.emitFile({ type: 'asset', fileName: '404.html', source: indexAsset.source })
          }
          // Netlify / Cloudflare Pages：重写所有路径到 index.html。
          this.emitFile({ type: 'asset', fileName: '_redirects', source: '/* /index.html 200\n' })
        }
      } satisfies Plugin
    ].filter(Boolean),
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url))
      }
    },
    server: {
      host: '0.0.0.0',
      port: Number.isFinite(developmentPort) ? developmentPort : 3000,
      strictPort: false,
      proxy: {
        // 仅开发模式使用 Vite 代理；生产静态部署默认走同域反向代理。
        '/api': {
          target: developmentBackendTarget,
          changeOrigin: true
        },
        '/media': {
          target: developmentBackendTarget,
          changeOrigin: true
        },
        '/static': {
          target: developmentBackendTarget,
          changeOrigin: true
        },
        '/ws': {
          target: developmentWebSocketTarget,
          changeOrigin: true,
          ws: true
        }
      }
    },
    preview: {
      host: '0.0.0.0',
      port: 3000,
      strictPort: true
    },
    test: {
      environment: 'happy-dom',
      globals: true,
      clearMocks: true,
      restoreMocks: true,
      include: ['src/**/__tests__/*.spec.ts']
    },
    build: {
      // 代码分割优化
      rollupOptions: {
        output: {
          manualChunks(moduleId) {
            if (!moduleId.includes('node_modules')) {
              return
            }

            // 核心框架
            if (
              moduleId.includes('/vue/')
              || moduleId.includes('vue-router')
              || moduleId.includes('/pinia/')
            ) {
              return 'vue-core'
            }

            // UI组件库
            if (
              moduleId.includes('naive-ui')
              || moduleId.includes('@vicons/fluent')
              || moduleId.includes('@css-render')
              || moduleId.includes('@juggle/resize-observer')
            ) {
              return 'naive-ui'
            }

            // 可视化库
            if (moduleId.includes('/echarts/')) {
              return 'echarts'
            }

            return 'vendor'
          }
        }
      },
      // 增加警告阈值
      chunkSizeWarningLimit: 600
    }
  }
})
