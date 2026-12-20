import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

// 測試對象是正式版，依最近一次 build 的種類決定啟動方式
const { preset } = JSON.parse(readFileSync('.output/nitro.json', 'utf8')) as { preset: string }
const host = '127.0.0.1'
const port = process.env.PORT ?? '3100'
const command = preset.includes('cloudflare')
  ? `npx wrangler --cwd .output dev --ip ${host} --port ${port} --persist-to "${join(tmpdir(), 'pulse-chat-e2e')}"`
  : 'node .output/server/index.mjs'

export default defineConfig({
  testDir: 'tests/e2e',
  // 所有測試共用同一個聊天室，必須依序執行
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://${host}:${port}`,
    trace: 'retain-on-failure'
  },
  webServer: {
    command,
    url: `http://${host}:${port}`,
    env: { HOST: host, PORT: port, WRANGLER_SEND_METRICS: 'false' },
    timeout: 120_000
  }
})
