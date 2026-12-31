<img src="public/logo.svg" alt="Pulse Chat logo" width="72">

# Pulse Chat — Nuxt 4 WebSocket 即時聊天室

使用 Nuxt 4 + Nitro 內建 WebSocket（crossws）打造的即時聊天 demo，介面參考 Slack、Mattermost 等團隊聊天產品的慣例。

**線上體驗：<https://chat.viccjiang.com>**

📖 **想進一步了解？** [專案 Wiki](https://github.com/viccjiang/websocket_chat_room/wiki) 有功能介紹、系統架構圖、Design System、開發流程與常見問題。各版本的更新內容請看 [Releases](https://github.com/viccjiang/websocket_chat_room/releases)。

## 功能

- 🔌 即時雙向通訊（WebSocket 廣播）
- 👥 即時在線成員名單與人數，有人加入或離開時立刻更新
- ✍️ 顯示誰正在輸入
- 💬 連續發言合併顯示，跨日時加上日期分隔
- 😀 滑過或點一下訊息就能加上表情回應，即時同步數量與回應的人
- 👤 使用者頭像（依暱稱產生色塊與縮寫）
- 🟢 連線狀態指示（在線 / 離線）
- 🔁 斷線自動重連，並顯示連線失敗、發言太快、聊天室已滿等提示
- 🧹 過濾訊息與暱稱的不雅字詞，送出前提示修改並保留草稿
- 🛡️ 限制發言頻率與連線數，在線期間暱稱不可重複
- 📱 原生 CSS 響應式版面，手機可從標題列打開成員名單與離開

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
│  ├─ Sidebar.vue              # 側邊欄（在線成員、個人狀態）
│  └─ ChatRoom.vue             # 聊天主畫面與輸入框
├─ composables/
│  └─ useChat.ts               # WebSocket 狀態中樞（連線、訊息、正在輸入、表情回應）
├─ types/
│  └─ chat.ts                  # 前後端共用訊息型別
├─ utils/
│  ├─ avatar.ts                # 暱稱 → 縮寫與頭像顏色
│  └─ formatTime.ts            # 時間與日期格式化
└─ assets/styles/             # 全域樣式（Sass @use 模組化）
   ├─ main.scss               # 進入點，@use 組合所有 partial
   ├─ _tokens.scss            # Design Tokens：顏色、字級、間距、圓角
   ├─ _reset.scss             # 全域 reset
   ├─ _mixins.scss            # 共用寫法：按鈕、頭像、狀態燈號
   ├─ _layout.scss            # .app + 響應式 breakpoint
   ├─ _onboarding.scss        # 登入卡片
   ├─ _sidebar.scss           # 側邊欄
   ├─ _chat.scss              # 標題列、訊息、表情回應
   └─ _composer.scss          # 輸入框、正在輸入提示

public/                        # logo 與網站圖示

server/
├─ entry.cloudflare.ts         # Cloudflare 版進入點，避免找不到的檔案被快取
├─ routes/
│  └─ _ws.ts                   # WebSocket handler，伺服器端驗證與廣播
├─ plugins/
│  └─ websocket-guard.ts       # WebSocket 連線的前置檢查
└─ utils/
   ├─ ip.ts                    # 來源判斷，用於連線數限制
   └─ limits.ts                # 訊息大小上限

shared/utils/                  # 前後端共用規則
├─ name.ts                     # 暱稱整理與比對
├─ reactions.ts                # 可用的表情回應
└─ chat-language.ts            # 不雅字詞過濾

tests/e2e/                     # Playwright 測試（聊天流程、安全性）
```

## 技術重點

- **即時通訊**：瀏覽器與伺服器用 WebSocket 保持連線，有人發言時由伺服器直接推送給所有人，不必反覆詢問有沒有新訊息
- **斷線重連**：斷線後自動重試，間隔逐次拉長，避免伺服器恢復時一次湧入大量連線；仍然失敗就顯示「重新連線」按鈕
- **伺服器端檢查**：發言頻率、連線數、暱稱重複與不雅字詞都由伺服器把關，前端的提示只是方便使用者，繞過網頁也無法略過
- **部署**：線上版使用 Cloudflare Workers，所有人連到同一個 Durable Object，才能互相收到訊息；沒有人發言時會休眠，節省用量
- **隱私**：伺服器不保存聊天紀錄；線上版使用 Cloudflare Web Analytics 統計瀏覽量與載入速度，不包含暱稱與聊天內容
- **Design System**：顏色、字級、間距與圓角集中在 `_tokens.scss`，元件只使用變數；文字與底色的對比都在 4.5 以上，手機的主要按鈕至少 44px
- **目前的取捨**：作品以即時通訊為主，所以只有一個聊天室，沒有帳號與歷史訊息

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

平時由 Dependabot 每週檢查套件更新，發現漏洞時自動開 PR 修補，同樣要通過 CI 並由人確認。上游套件還沒更新、無法自動修補時，在 `package.json` 的 `overrides` 指定修補版本。

commit、push、merge 之前都要各檢查一次：沒有金鑰、個資或本機路徑，也沒有帶來新的安全漏洞。
