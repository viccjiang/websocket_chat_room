import { MAX_PAYLOAD } from '../utils/limits'

// WebSocket 層預設會接受任何路徑的連線，而且它們也會收到聊天室的廣播。
// 這裡拒絕沒有對應處理程式的路徑，確保每條連線都經過 routes/_ws.ts 的檢查
export default defineNitroPlugin((nitroApp) => {
  const websocket = nitroApp.h3App.websocket
  // Node 主機：超過大小的訊息在接收階段就中斷，不會先佔用記憶體（Cloudflare 會忽略這項設定）
  Object.assign(websocket, { serverOptions: { maxPayload: MAX_PAYLOAD } })

  const resolve = websocket.resolve
  websocket.resolve = async (info) => {
    const hooks = await resolve?.(info)
    return hooks?.upgrade ? hooks : { upgrade: () => new Response('Not Found', { status: 404 }) }
  }
})
