import { fileURLToPath } from 'node:url'

const title = 'Pulse Chat｜免註冊的即時聊天室'
const description = '輸入暱稱就能加入的即時聊天室，支援正在輸入提示、表情回應與斷線自動重連，不保存聊天紀錄。'

export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  devtools: { enabled: true },
  css: ['~/assets/styles/main.scss'],
  app: {
    head: {
      htmlAttrs: { lang: 'zh-Hant-TW' },
      title,
      meta: [
        { name: 'description', content: description },
        // 分享連結時顯示的標題與說明
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'website' },
        { property: 'og:url', content: 'https://chat.viccjiang.com/' }
      ],
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: '48x48' }, // 不支援 SVG 圖示的瀏覽器使用
        { rel: 'icon', href: '/logo.svg', type: 'image/svg+xml', sizes: 'any' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }
      ]
    }
  },
  // 首頁不需要伺服器運算，build 時直接產生靜態檔
  routeRules: {
    '/': { prerender: true }
  },
  // 安全標頭只在正式版啟用，開發模式的 DevTools 與熱更新需要較寬鬆的規則
  $production: {
    routeRules: {
      '/**': {
        headers: {
          // Nuxt 會在頁面內嵌一段設定用的 script，所以需要 'unsafe-inline'
          // cloudflareinsights 是 Cloudflare Web Analytics 的流量統計程式，只開放這個路徑
          'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com/beacon.min.js/; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
          'X-Frame-Options': 'DENY',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'same-origin',
          'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
          'Strict-Transport-Security': 'max-age=31536000'
        }
      }
    }
  },
  hooks: {
    // 只有 Cloudflare 版需要，Node 版使用預設的進入點
    'nitro:init'(nitro) {
      if (nitro.options.preset === 'cloudflare-durable') {
        nitro.options.entry = fileURLToPath(new URL('./server/entry.cloudflare.ts', import.meta.url))
      }
    }
  },
  nitro: {
    experimental: {
      websocket: true
    },
    // 只有用 cloudflare-durable preset build 時才會生效
    cloudflare: {
      deployConfig: true,
      nodeCompat: true,
      wrangler: {
        name: 'pulse-chat',
        // 正式網址只用自訂網域，部署時會自動建立 DNS 紀錄與憑證
        routes: [{ pattern: 'chat.viccjiang.com', custom_domain: true }],
        workers_dev: false,
        preview_urls: false,
        durable_objects: {
          bindings: [{ name: '$DurableObject', class_name: '$DurableObject' }]
        },
        migrations: [{ tag: 'v1', new_sqlite_classes: ['$DurableObject'] }]
      }
    }
  }
})
