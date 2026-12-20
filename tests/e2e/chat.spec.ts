import type { WebSocketRoute } from '@playwright/test'
import { bubble, expect, expectConnected, join, notice, say, submitName, test } from './helpers'

test('兩個人可以互相聊天，頁面沒有任何錯誤', async ({ page, browser }) => {
  const errors: string[] = []
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', e => errors.push(e.message))
  const other = await (await browser.newContext()).newPage()

  await join(page, 'Alice')
  await expectConnected(page)
  await join(other, 'Bob')
  await expect(page.getByText('2 online')).toBeVisible()

  await say(page, '你好，我是 Alice')
  await expect(bubble(other, '你好，我是 Alice')).toBeVisible()
  await expect(other.locator('.message .name')).toHaveText('Alice')
  await expect(page.locator('.message.mine .name')).toHaveText('你')
  await expect(notice(page)).toBeHidden()

  await other.context().close()
  await expect(page.getByText('1 online')).toBeVisible()
  expect(errors).toEqual([])
})

test('在線成員名單隨著有人加入和離開即時更新', async ({ page, connect }) => {
  const first = await connect('Zoe')
  await join(page, 'Mia')
  const members = page.getByRole('list', { name: '在線成員' }).getByRole('listitem')
  await expect(members).toHaveText(['Mia（你）', 'Zoe'])

  const second = await connect('Amy')
  await expect(members).toHaveText(['Mia（你）', 'Amy', 'Zoe'])
  // 名單只有暱稱，不包含瀏覽器識別碼等其他資料
  await expect.poll(() => second.messages[0]?.members?.toSorted()).toEqual(['Amy', 'Mia', 'Zoe'])

  first.ws.close()
  await expect(members).toHaveText(['Mia（你）', 'Amy'])
  // 畫面上的按鈕都要有作用，不放只有外觀的按鈕
  await expect(page.getByRole('button')).toHaveText(['⎋', '送出'])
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
  await expect(bubble(page, allowed)).toBeVisible()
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
    await expect(page.getByRole('button', { name: '進入工作區' })).toBeDisabled()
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
  await expect(page.locator('.bubble')).toHaveCount(10)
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
  await expect(bubble(page, '斷線前')).toBeVisible()

  await connection!.close()
  await expect(notice(page)).toContainText('正在重新連線')
  await expectConnected(page)
  await expect(notice(page)).toBeHidden()
  await say(page, '重連後')
  await expect(page.locator('.message.mine .bubble')).toHaveText(['斷線前', '重連後'])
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
  await expect(second.getByText('1 online')).toBeVisible()
})

test.describe('手機', () => {
  test.use({ viewport: { width: 375, height: 812 } })

  test('側邊欄隱藏，聊天畫面佔滿寬度', async ({ page }) => {
    await join(page, 'Mobile')
    await expectConnected(page)
    await expect(page.locator('.sidebar')).toBeHidden()
    expect((await page.locator('.chat').boundingBox())?.width).toBe(375)
  })
})
