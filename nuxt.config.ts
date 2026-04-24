export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  devtools: { enabled: true },
  css: ['~/assets/styles/main.scss'],
  nitro: {
    experimental: {
      websocket: true
    }
  }
})
