# Pulse Workspace — Nuxt 4 WebSocket 即時聊天室

使用 Nuxt 4 + Nitro 內建 WebSocket（crossws）打造的即時聊天 demo，UI 參考 Slack / Discord 的工作區風格。

## 功能

- 🔌 即時雙向通訊（WebSocket 廣播）
- 👥 即時在線人數、加入／離開系統訊息
- 💬 多頻道側邊欄（#general / #random / #engineering / #design）
- 👤 私訊清單、使用者頭像（依暱稱產生色塊與縮寫）
- 🟢 連線狀態指示（在線 / 離線）
- 📱 原生 CSS 響應式版面

> 目前頻道與私訊清單為前端展示用的靜態資料，訊息實際仍透過單一 WebSocket 廣播。

## 啟動

```bash
npm install
npm run dev
```

開啟 <http://localhost:3000>，用兩個瀏覽器分頁各自輸入暱稱即可互傳訊息。

### 其他指令

```bash
npm run build      # 產生正式 build
npm run preview    # 預覽正式 build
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
└─ routes/
   └─ _ws.ts                   # WebSocket handler，伺服器端廣播
```

## 技術細節

- **WebSocket endpoint**：`ws://localhost:3000/_ws`（HTTPS 時自動升級為 `wss://`）
- **啟用方式**：`nuxt.config.ts` 中的 `nitro.experimental.websocket: true`
- **訊息協議**：JSON，型別定義集中於 `app/types/chat.ts`
  - Client → Server：`{ type: 'chat', user, text }`
  - Server → Client：`{ type: 'chat' | 'system', user?, text, peerId?, time, online? }`
- **廣播**：Server 以記憶體 `Set<Peer>` 保存連線（**單實例**，不支援多 instance 水平擴展；如需擴展可改用 Redis pub/sub）
- **安全**：訊息內容在 server 端會截斷到 500 字

## 技術棧

- [Nuxt 4](https://nuxt.com)
- [Vue 3.5](https://vuejs.org)
- [crossws](https://github.com/unjs/crossws) — Nitro WebSocket 層
- Sass（原生 CSS 變數 + SCSS `@use` 模組化）
