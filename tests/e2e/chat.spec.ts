import type { WebSocketRoute } from '@playwright/test'
import { expect, expectConnected, join, memberNames, messageText, notice, onlineCount, say, submitName, test } from './helpers'

test('網頁有標題、簡介與圖示', async ({ page, request }) => {
  await page.goto('/')
  await expect(page).toHaveTitle(/^Pulse Chat/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant-TW')
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /即時聊天室/)
  // 檢查檔案開頭，避免網址存在但內容其實是網頁
  for (const [path, start] of [['/logo.svg', '<svg'], ['/favicon.ico', '\0\0\x01\0'], ['/apple-touch-icon.png', '\x89PNG']] as const) {
    await expect(page.locator(`link[href="${path}"]`), path).toHaveCount(1)
    const response = await request.get(path)
    expect(response.status(), path).toBe(200)
    expect((await response.body()).toString('latin1').startsWith(start), path).toBe(true)
  }
  await expect.poll(() => page.locator('img.logo').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
})

test('兩個人可以互相聊天，頁面沒有任何錯誤', async ({ page, browser }) => {
  const errors: string[] = []
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', e => errors.push(e.message))
  const other = await (await browser.newContext()).newPage()

  await join(page, 'Alice')
  await expectConnected(page)
  await join(other, 'Bob')
  await expect(onlineCount(page)).toHaveText('成員 2')

  await say(page, '你好，我是 Alice')
  await expect(messageText(other, '你好，我是 Alice')).toBeVisible()
  await expect(other.locator('.message .name')).toHaveText('Alice')
  await expect(page.locator('.message .name')).toHaveText('Alice（你）')
  await expect(page.locator('.day-separator')).toHaveText('今天')
  await expect(page.getByText('已連線', { exact: true })).toBeVisible()
  await expect(page.locator('.system-msg').last()).toContainText('Bob 加入聊天室')
  await expect(notice(page)).toBeHidden()

  await other.context().close()
  await expect(onlineCount(page)).toHaveText('成員 1')
  await expect(page.locator('.system-msg').last()).toContainText('Bob 離開聊天室')
  expect(errors).toEqual([])
})

test('在線成員名單隨著有人加入和離開即時更新', async ({ page, connect }) => {
  const first = await connect('Zoe')
  await join(page, 'Mia')
  const members = memberNames(page)
  await expect(members).toHaveText(['Mia（你）', 'Zoe'])

  const second = await connect('Amy')
  await expect(members).toHaveText(['Mia（你）', 'Amy', 'Zoe'])
  // 名單只有暱稱，不包含瀏覽器識別碼等其他資料
  await expect.poll(() => second.messages[0]?.members?.toSorted()).toEqual(['Amy', 'Mia', 'Zoe'])

  first.ws.close()
  await expect(members).toHaveText(['Mia（你）', 'Amy'])
  // 畫面上的按鈕都要有作用，不放只有外觀的按鈕
  await expect(page.getByRole('button')).toHaveCount(2)
  await expect(page.getByRole('button', { name: '離開' })).toBeVisible()
  await expect(page.getByRole('button', { name: '送出' })).toBeVisible()
})

test('別人打字時顯示正在輸入，送出後消失', async ({ page, browser }) => {
  const other = await (await browser.newContext()).newPage()
  await join(page, 'Alice')
  await join(other, 'Bob')
  await expect(onlineCount(other)).toHaveText('成員 2')

  await other.getByPlaceholder('傳訊息到').fill('打到一半')
  await expect(page.getByText('Bob 正在輸入…')).toBeVisible()
  await expect(other.getByText('正在輸入')).toBeHidden()
  await other.getByRole('button', { name: '送出' }).click()
  await expect(messageText(page, '打到一半')).toBeVisible()
  await expect(page.getByText('正在輸入')).toBeHidden()
  await other.getByPlaceholder('傳訊息到').fill('接著打下一則')
  await expect(page.getByText('Bob 正在輸入…')).toBeVisible()
  await other.context().close()
})

test('停止打字或離開後，正在輸入的提示會消失', async ({ page, connect }) => {
  await page.clock.install()
  await join(page, 'Alice')
  const [bob, carol] = [await connect('Bob'), await connect('Carol')]
  await expect(onlineCount(page)).toHaveText('成員 3')
  bob.send({ type: 'typing' })
  await expect(page.getByText('Bob 正在輸入…')).toBeVisible()
  carol.send({ type: 'typing' })
  await expect(page.getByText('Bob、Carol 正在輸入…')).toBeVisible()

  carol.ws.close()
  await expect(page.getByText('Bob 正在輸入…')).toBeVisible()
  await page.clock.fastForward(6000)
  await expect(page.getByText('正在輸入')).toBeHidden()
})

test('可以對訊息加上和取消表情回應，雙方同步', async ({ page, browser }) => {
  const other = await (await browser.newContext()).newPage()
  await join(page, 'Alice')
  await join(other, 'Bob')
  await expect(onlineCount(other)).toHaveText('成員 2')
  await say(page, '今天上線了')
  await say(page, '另一則')

  const message = other.locator('.message', { has: messageText(other, '今天上線了') })
  await message.hover()
  const picker = other.getByRole('group', { name: '選擇表情' })
  await picker.getByRole('button', { name: '🎉' }).click()
  await other.mouse.move(0, 0)
  await expect(picker).toBeHidden()

  const mine = page.locator('.message', { has: messageText(page, '今天上線了') }).locator('.reaction')
  await expect(mine).toHaveText('🎉 1')
  await expect(mine).toHaveAttribute('aria-pressed', 'false')
  await mine.click()
  await expect(mine).toHaveText('🎉 2')
  await expect(message.getByRole('button', { name: '🎉 Bob、Alice' })).toHaveText('🎉 2')
  await expect(page.locator('.reaction')).toHaveCount(1)

  await message.locator('.reaction').click()
  await expect(mine).toHaveText('🎉 1')
  await mine.click()
  await expect(page.locator('.reaction')).toHaveCount(0)
  await other.context().close()
})

test('只用鍵盤也能加上表情回應', async ({ page }) => {
  await join(page, 'Alice')
  await say(page, '鍵盤測試')
  await expect(messageText(page, '鍵盤測試')).toBeVisible()
  const trigger = page.getByRole('button', { name: '加上表情回應' })
  const picker = page.getByRole('group', { name: '選擇表情' })
  await trigger.focus()
  await page.keyboard.press('Enter')
  await expect(picker).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(picker).toBeHidden()
  await expect(trigger).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page.locator('.reaction')).toHaveText('👍 1')
  await expect(trigger).toBeFocused()
})

test('不雅字詞顯示提示並保留草稿，改成一般詞彙即可送出', async ({ page, connect }) => {
  const listener = await connect('Listener')
  await join(page, 'Writer')
  await expectConnected(page)
  const draft = page.getByPlaceholder('傳訊息到')
  const submit = page.getByRole('button', { name: '送出' })
  for (const text of ['他媽的', '操你妈', '幹！', '這是ＦｕＣＫ！', '王八\u200b蛋']) {
    await draft.fill(text)
    await expect(submit).toBeDisabled()
    await draft.press('Enter')
    await expect(draft).toHaveValue(text)
    await expect(draft).toHaveAccessibleDescription('訊息含有不雅字詞，請修改後再送出。')
  }
  const allowed = '幹部把蘑菇 shiitake 寄到 Scunthorpe。'
  await say(page, allowed)
  await expect(messageText(page, allowed)).toBeVisible()
  await expect.poll(() => listener.messages.filter(m => m.type === 'chat').map(m => m.text)).toEqual([allowed])
})

test('伺服器拒絕不雅訊息後，同一條連線可以繼續發言', async ({ connect }) => {
  const listener = await connect('Listener')
  const writer = await connect('Writer')
  writer.say('王八蛋')
  await expect.poll(writer.errorCode).toBe('language_blocked')
  writer.say('大家好')
  await expect.poll(() => listener.messages.filter(m => m.type === 'chat').map(m => m.text)).toEqual(['大家好'])
  expect(listener.errorCode()).toBeUndefined()
})

test('不雅暱稱在登入畫面顯示提示，改名後可以加入', async ({ page }) => {
  await page.goto('/')
  const field = page.getByLabel('顯示名稱')
  for (const name of ['王八蛋', 'ＦｕＣＫ', '他\u2800媽的']) {
    await expect(async () => {
      await field.fill('')
      await field.fill(name)
      await expect(field).toHaveAccessibleDescription('暱稱含有不雅字詞，請換一個。', { timeout: 500 })
    }).toPass()
    await expect(page.getByRole('button', { name: '進入聊天室' })).toBeDisabled()
    await field.press('Enter')
    await expect(field).toHaveValue(name)
  }
  await submitName(page, '幹部')
  await expectConnected(page)
})

test('伺服器拒絕不雅暱稱，對方不能發言也不算在人數內', async ({ connect }) => {
  const listener = await connect('Listener')
  const blocked = await connect('王八蛋')
  await expect.poll(blocked.errorCode).toBe('name_blocked')
  const next = await connect('Friendly')
  await expect.poll(() => next.messages[0]?.online).toBe(2)
  expect(blocked.messages.filter(m => m.type !== 'error')).toEqual([])
  expect(listener.messages.some(m => m.online === 3)).toBe(false)
})

test('暱稱已有人使用時，回到登入畫面並可以改名', async ({ page, connect }) => {
  await connect('Vic')
  await join(page, 'Vic')
  await expect(page.getByRole('alert')).toContainText('這個暱稱已經有人使用')
  await expect(page.getByLabel('顯示名稱')).toHaveValue('Vic')

  await submitName(page, 'Vic2')
  await expectConnected(page)
})

test('發言太快時提示使用者，多的訊息不會送出', async ({ page, connect }) => {
  const other = await connect('Listener')
  await join(page, 'Speedy')
  await expectConnected(page)
  for (let i = 1; i <= 11; i++) await say(page, `第 ${i} 則`)

  await expect(notice(page)).toContainText('發言太快了')
  await expect(page.locator('.message .text')).toHaveCount(10)
  expect(other.messages.filter(m => m.type === 'chat')).toHaveLength(10)
})

test('斷線後自動重連，暱稱和聊天內容都保留', async ({ page }) => {
  let connection: WebSocketRoute | undefined
  await page.routeWebSocket(/\/_ws/, (ws) => {
    connection = ws
    ws.connectToServer()
  })
  await join(page, 'Rejoiner')
  await expectConnected(page)
  await say(page, '斷線前')
  await expect(messageText(page, '斷線前')).toBeVisible()

  await connection!.close()
  await expect(notice(page)).toContainText('正在重新連線')
  await expectConnected(page)
  await expect(notice(page)).toBeHidden()
  await say(page, '重連後')
  await expect(page.locator('.message .text')).toHaveText(['斷線前', '重連後'])
})

test('一直連不上時，顯示聊天室暫時無法使用並可手動重連', async ({ page }) => {
  let available = false
  await page.routeWebSocket(/\/_ws/, (ws) => {
    if (available) ws.connectToServer()
    else void ws.close()
  })
  await page.clock.install()
  await join(page, 'Waiter')
  for (let attempt = 1; attempt <= 5; attempt++) {
    await expect(notice(page)).toContainText(`第 ${attempt} 次，共 5 次`)
    await page.clock.fastForward(17_000)
  }
  await expect(notice(page)).toContainText('聊天室暫時無法使用')

  available = true
  await page.getByRole('button', { name: '重新連線' }).click()
  await expectConnected(page)
})

test('聊天室額滿時說明原因，有空位後可以加入', async ({ page, connect }) => {
  const guests = await Promise.all(Array.from({ length: 100 }, (_, i) => connect(`Guest ${i}`)))
  await join(page, 'Latecomer')
  await expect(notice(page)).toContainText('聊天室已滿（上限 100 人）')

  guests[0]!.ws.close()
  await expect.poll(() => guests[1]!.messages.at(-1)?.online).toBe(99)
  await page.getByRole('button', { name: '重新連線' }).click()
  await expectConnected(page)
})

test('同一個瀏覽器開第二個分頁用相同暱稱，會取代第一個', async ({ page, context }) => {
  await join(page, 'TwoTabs')
  await expectConnected(page)
  const second = await context.newPage()
  await join(second, 'TwoTabs')
  await expectConnected(second)
  await expect(notice(page)).toContainText('你已在其他分頁用同一個暱稱登入')
  await expect(onlineCount(second)).toHaveText('成員 1')
})

test.describe('手機', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true })

  test('點一下訊息打開表情選單，選完或點其他地方就關閉', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await join(page, 'Tapper')
    await say(page, '點我')
    const message = messageText(page, '點我')
    const picker = page.getByRole('group', { name: '選擇表情' })
    await message.tap()
    for (const emoji of await picker.getByRole('button').all()) await expect(emoji).toBeInViewport({ ratio: 1 })
    await picker.getByRole('button', { name: '😢' }).tap()
    await expect(page.locator('.reaction')).toHaveText('😢 1')
    await expect(picker).toBeHidden()
    // 有觸控螢幕的筆電：滑鼠已經停在訊息上，再用手指點也要維持打開
    await message.hover()
    await expect(picker).toBeVisible()
    await message.tap()
    await expect(picker).toBeVisible()
    await page.locator('.message-list').tap({ position: { x: 20, y: 20 } })
    await expect(picker).toBeHidden()
  })

  test('側邊欄隱藏，聊天畫面佔滿寬度', async ({ page }) => {
    await join(page, 'Mobile')
    await expectConnected(page)
    await expect(page.locator('.sidebar')).toBeHidden()
    expect((await page.locator('.chat').boundingBox())?.width).toBe(375)
  })

  test('標題列直接看得到離開按鈕，小尺寸手機也不會超出畫面', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await join(page, 'Small')
    await expectConnected(page)
    const leave = page.getByRole('button', { name: '離開' })
    await expect(leave).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: '成員 1' })).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    await leave.click()
    await expect(page.getByLabel('顯示名稱')).toBeVisible()
  })

  test('可以打開成員名單、關閉，並離開聊天室', async ({ page, connect }) => {
    await connect('Zoe')
    await join(page, 'Mobile')
    await expectConnected(page)
    const open = page.getByRole('button', { name: '成員 2' })
    await open.click()
    await expect(memberNames(page)).toHaveText(['Mobile（你）', 'Zoe'])

    await page.getByRole('button', { name: '關閉' }).click()
    await expect(page.locator('.sidebar')).toBeHidden()
    await expect(open).toBeFocused()
    await open.click()
    await page.keyboard.press('Escape')
    await expect(page.locator('.sidebar')).toBeHidden()
    await open.click()
    await page.mouse.click(360, 400) // 面板以外的地方
    await expect(page.locator('.sidebar')).toBeHidden()

    await page.getByRole('button', { name: '離開' }).click()
    await expect(page.getByLabel('顯示名稱')).toBeVisible()
    await submitName(page, 'Again')
    await expectConnected(page)
    await expect(page.locator('.sidebar')).toBeHidden()
  })

  test('面板打開時轉成橫向，聊天畫面仍可操作', async ({ page }) => {
    await join(page, 'Rotate')
    await expectConnected(page)
    await page.getByRole('button', { name: '成員 1' }).click()
    await page.setViewportSize({ width: 812, height: 375 })
    await expect(page.locator('.sidebar')).toBeVisible()
    await say(page, '橫向也能聊')
    await expect(messageText(page, '橫向也能聊')).toBeVisible()
  })
})
