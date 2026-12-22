import worker, { $DurableObject } from 'nitropack/presets/cloudflare/runtime/cloudflare-durable'

export { $DurableObject }

// Cloudflare 會依網址替 /_nuxt/ 底下的回應加上「快取一年」，連找不到檔案的 404 也算在內。
// 部署切換時若剛好遇到，瀏覽器會記住這個結果，畫面就一直沒有樣式，所以 404 一律不快取。
// 相關問題：https://github.com/nitrojs/nitro/issues/4648，Nitro 修正後可以移除這個檔案
export default {
  ...worker,
  async fetch(...args: Parameters<NonNullable<typeof worker.fetch>>) {
    const response = await worker.fetch!(...args)
    if (response.status !== 404) return response
    const headers = new Headers(response.headers)
    headers.set('Cache-Control', 'no-store')
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
  }
}
