# Pulse Workspace — Nuxt 4 WebSocket 即時聊天室

使用 Nuxt 4 + Nitro 內建 WebSocket（crossws）打造的即時聊天 demo，UI 參考 Slack / Discord 的工作區風格。

**線上體驗：<https://chat.viccjiang.com>**

## 功能

- 🔌 即時雙向通訊（WebSocket 廣播）
- 👥 即時在線人數、加入／離開系統訊息
- 💬 多頻道側邊欄（#general / #random / #engineering / #design）
- 👤 私訊清單、使用者頭像（依暱稱產生色塊與縮寫）
- 🟢 連線狀態指示（在線 / 離線）
- 🔁 斷線自動重連，並顯示連線失敗、發言太快、聊天室已滿等提示
- 🧹 過濾訊息與暱稱的不雅字詞，送出前提示修改並保留草稿
- 🛡️ 限制發言頻率與連線數，在線期間暱稱不可重複
- 📱 原生 CSS 響應式版面

> 目前頻道與私訊清單為前端展示用的靜態資料，訊息實際仍透過單一 WebSocket 廣播。

## 啟動

需要 Node.js 24.24.0 以上的 24.x 版（見 `.nvmrc`）。

```bash
npm install
npm run dev
```

開啟 <http://localhost:3000>，用兩個瀏覽器分頁各自輸入暱稱即可互傳訊息。

### 其他指令

```bash
npm run build              # 產生正式 build（Node 主機）
npm run build:cloudflare   # 產生正式 build（Cloudflare Workers + Durable Objects）
npm run preview            # 預覽正式 build
npm start                  # 啟動正式 build（Node 主機）
npm run test:e2e           # 對最近一次 build 的版本跑 Playwright 測試
                           # 第一次要先執行 npx playwright install chromium
```

## 專案結構

```
app/
├─ app.vue                     # 進入點，組合 LoginCard / Sidebar / ChatRoom
├─ components/
│  ├─ LoginCard.vue            # 登入暱稱卡片
│  ├─ Sidebar.vue              # 工作區側邊欄（頻道、私訊、個人狀態）
│  └─ ChatRoom.vue             # 聊天主畫面與輸入框
├─ composables/
│  └─ useChat.ts               # WebSocket 狀態中樞（connect / send / leave）
├─ types/
│  └─ chat.ts                  # 前後端共用訊息型別
├─ utils/
│  ├─ avatar.ts                # 暱稱 → 縮寫與色碼
│  └─ formatTime.ts            # 時間格式化
└─ assets/styles/             # 全域樣式（Sass @use 模組化）
   ├─ main.scss               # 進入點，@use 組合所有 partial
   ├─ _tokens.scss            # Design Tokens（CSS 變數）
   ├─ _reset.scss             # 全域 reset
   ├─ _mixins.scss            # btn-reset / truncate
   ├─ _layout.scss            # .app + 響應式 breakpoint
   ├─ _onboarding.scss        # 登入卡片
   ├─ _sidebar.scss           # 側邊欄
   ├─ _chat.scss              # 聊天主畫面、訊息氣泡
   └─ _composer.scss          # 輸入框 + toolbar

server/
├─ routes/
│  └─ _ws.ts                   # WebSocket handler，伺服器端驗證與廣播
├─ plugins/
│  └─ websocket-guard.ts       # WebSocket 連線的前置檢查
└─ utils/
   ├─ ip.ts                    # 來源判斷，用於連線數限制
   └─ limits.ts                # 訊息大小上限

shared/utils/                  # 前後端共用規則
├─ name.ts                     # 暱稱整理與比對
└─ chat-language.ts            # 不雅字詞過濾

tests/e2e/                     # Playwright 測試（聊天流程、安全性）
```

## 技術細節

- **WebSocket endpoint**：`ws://localhost:3000/_ws`（HTTPS 時自動升級為 `wss://`）
- **啟用方式**：`nuxt.config.ts` 中的 `nitro.experimental.websocket: true`
- **訊息協議**：JSON，型別定義集中於 `app/types/chat.ts`
  - 連線網址：`/_ws?name=<暱稱>&client=<瀏覽器識別碼>`，暱稱以連線時的為準，訊息內不再帶暱稱
  - Client → Server：`{ type: 'chat', text }`
  - Server → Client：`{ type: 'chat' | 'system', user?, text, peerId?, time, online? }`
  - Server → Client（錯誤）：`{ type: 'error', code: 'rate_limited' | 'language_blocked' | 'flood' | 'room_full' | 'ip_limit' | 'name_taken' | 'name_blocked' | 'replaced', text, time }`
- **廣播**：Server 透過 crossws 的 `peer.peers` 取得目前連線（**單實例**，不支援多 instance 水平擴展；如需擴展可改用 Redis pub/sub）
- **限制**：訊息最多 500 字、暱稱最多 20 字；每人 10 秒內最多 10 則，持續洗版會斷線；聊天室上限 100 人，同一個 IP 最多 10 個連線（數值在 `server/routes/_ws.ts` 開頭）
- **安全**：在線期間暱稱不可重複（大小寫、全形半形視為相同）；只接受同網域網頁連到 `/_ws` 的 WebSocket 連線；單則訊息上限 8 KB；正式版會加上 CSP 等安全標頭（設定在 `nuxt.config.ts`）
- **隱私**：伺服器不保存聊天紀錄；來源 IP 只用來計算連線數，不會傳給其他使用者。線上版使用 Cloudflare Web Analytics 統計瀏覽量與載入速度，不包含暱稱與聊天內容
- **不雅字詞**：前後端共用同一套規則，繞過網頁直接送出的訊息或暱稱也會被伺服器擋下
- **重連**：斷線後自動重試 5 次，仍失敗則顯示提示與「重新連線」按鈕

## 技術棧

- [Nuxt 4](https://nuxt.com)
- [Vue 3.5](https://vuejs.org)
- [crossws](https://github.com/unjs/crossws) — Nitro WebSocket 層
- Sass（原生 CSS 變數 + SCSS `@use` 模組化）
- [Cloudflare Workers](https://workers.cloudflare.com) + Durable Objects — 線上版執行環境
- [Playwright](https://playwright.dev) + GitHub Actions — 自動化測試與 CI

## 開發流程

1. 開 issue，從 `main` 開分支改動
2. Node 與 Cloudflare 兩種版本都 build，並通過 `npm run test:e2e`
3. 發 PR，CI（套件漏洞檢查與兩種版本的 e2e 測試）全部通過才能 merge

commit、push、merge 之前都要各檢查一次：沒有金鑰、個資或本機路徑，也沒有帶來新的安全漏洞。
