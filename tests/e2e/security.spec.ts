import { messageText, chat, expect, expectConnected, join, test } from './helpers'

test('正式版帶有安全標頭', async ({ request }) => {
  const headers = (await request.get('/')).headers()
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
  // 外部程式只允許 Cloudflare 的流量統計，多開放來源時要在這裡一併確認
  expect(headers['content-security-policy']).toContain("script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com/beacon.min.js/;")
  expect(headers['x-frame-options']).toBe('DENY')
  expect(headers['x-content-type-options']).toBe('nosniff')
  expect(headers['referrer-policy']).toBe('same-origin')
})

test('靜態檔長時間快取，但找不到的檔案不能被快取', async ({ request }) => {
  const html = await (await request.get('/')).text()
  const script = await request.get(html.match(/\/_nuxt\/[\w-]+\.js/)![0])
  expect(script.status()).toBe(200)
  expect(script.headers()['cache-control']).toContain('immutable')
  // 部署切換時可能短暫找不到檔案，被瀏覽器記住的話，畫面會一直沒有樣式
  const missing = await request.get('/_nuxt/missing.css')
  expect(missing.status()).toBe(404)
  expect(missing.headers()['cache-control']).toMatch(/^(no-store|no-cache)$/)
  expect(missing.headers()['x-content-type-options']).toBe('nosniff')
})

test('訊息和暱稱裡的 HTML 只會顯示成文字', async ({ page, connect }) => {
  await join(page, 'Reader')
  await expectConnected(page)
  const attacker = await connect('<b>Mallory</b>')
  const html = '<img src=x onerror="document.title=\'hacked\'">'
  attacker.say(html)
  await expect(messageText(page, html)).toBeVisible()
  await expect(page.locator('.message .name')).toHaveText('<b>Mallory</b>')
  await expect(page.locator('.message img, .message b')).toHaveCount(0)
  await expect(page).not.toHaveTitle('hacked')
})

test('其他網站不能連線，換路徑也不行', async ({ connect, baseURL }) => {
  const evil = 'https://evil.example'
  for (const path of ['/_ws', '/foo', '/_ws/x', '/_WS']) {
    await expect(connect('Spy', { path, origin: evil }), path).rejects.toThrow('連線被拒絕')
  }
  await expect(connect('Spy', { origin: 'null' })).rejects.toThrow('連線被拒絕')
  await connect('Friend', { origin: baseURL })
})

test('不能用看起來相同的暱稱冒充別人', async ({ connect }) => {
  await connect('Alice')
  const disguises = [
    'aLICE', 'Ａｌｉｃｅ', '  Alice ',
    ...['\u200B', '\u3164', '\u115F', '\uFFA0', '\u2800', '\u034F', '\uFE0F', '\u{E0100}'].map(c => `Alice${c}`)
  ]
  const reserved = ['你', '系統', '匿名', '你\u3164', '', '\u200B', '\u3164', '\u2800']
  for (const name of [...disguises, ...reserved]) {
    const impostor = await connect(name)
    await expect.poll(impostor.errorCode, { message: JSON.stringify(name) }).toBe('name_taken')
  }
})

test('不採用訊息自稱的暱稱，異常格式也不影響其他人', async ({ page, connect }) => {
  await join(page, 'Reader')
  await expectConnected(page)
  const attacker = await connect('Mallory')
  for (const raw of ['null', '{{{', '{"type":"chat","text":{"toString":null}}', '{"type":"chat","user":{"a":1},"text":"偽造"}']) attacker.ws.send(raw)
  await expect(messageText(page, '偽造')).toBeVisible()
  await expect(page.locator('.message .name')).toHaveText('Mallory')
})

test('表情回應不能冒名，也不接受清單以外的內容', async ({ connect }) => {
  const [alice, mallory] = [await connect('Alice'), await connect('Mallory')]
  alice.say('原本的訊息')
  await expect.poll(() => mallory.heard('原本的訊息')?.id).toBeTruthy()
  const id = mallory.heard('原本的訊息')!.id
  const valid = { type: 'reaction', id, emoji: '👍', on: true }
  for (const bad of [
    { ...valid, emoji: '<img src=x>' }, { ...valid, emoji: '💣' }, { ...valid, emoji: ['👍'] }, { ...valid, emoji: '__proto__' },
    { ...valid, id: 'x'.repeat(5000) }, { ...valid, id: { a: 1 } }, { ...valid, on: 'yes' }, { type: 'reaction' }
  ]) mallory.send(bad)
  mallory.send({ ...valid, user: 'Alice', extra: '多餘的資料' })

  await expect.poll(() => alice.messages.filter(m => m.type === 'reaction')).toEqual([{ ...valid, user: 'Mallory' }])
})

test('正在輸入不能冒名，頻率和發言分開計算，持續濫發會被斷線', async ({ connect }) => {
  const listener = await connect('Listener')
  const typist = await connect('Typist')
  for (let i = 0; i < 20; i++) typist.send({ type: 'typing', user: 'Listener', text: '夾帶的文字' })
  typist.say('還是可以發言')
  await expect.poll(() => listener.heard('還是可以發言')?.user).toBe('Typist')
  const received = listener.messages.filter(m => m.type === 'typing')
  expect(received).toHaveLength(20)
  expect(received.every(m => JSON.stringify(m) === JSON.stringify({ type: 'typing', user: 'Typist' }))).toBe(true)

  for (let i = 0; i < 20; i++) typist.send({ type: 'typing' })
  await expect.poll(() => typist.messages.some(m => m.code === 'flood')).toBe(true)
  await expect.poll(() => listener.messages.at(-1)?.online).toBe(1)
  expect(listener.messages.filter(m => m.type === 'typing')).toHaveLength(20)
})

test('持續洗版會被斷線，其他人只看到限額內的訊息', async ({ connect }) => {
  const listener = await connect('Listener')
  const flooder = await connect('Flooder')
  for (let i = 0; i < 200; i++) flooder.say('洗版')
  await expect.poll(() => flooder.messages.some(m => m.code === 'flood')).toBe(true)
  await expect.poll(() => listener.messages.at(-1)?.online).toBe(1)
  expect(listener.messages.filter(m => m.text === '洗版')).toHaveLength(10)
})

test('一則超大訊息不會讓聊天室當掉', async ({ connect }) => {
  const [alice, bob] = [await connect('Alice'), await connect('Bob')]
  const heavy = await connect('Heavy')
  await expect.poll(() => bob.messages.at(-1)?.online).toBe(3)
  heavy.ws.send(`{"type":"chat","text":"過大的訊息","a":[${'{},'.repeat(10_000_000)}{}]}`)
  await expect.poll(() => bob.messages.at(-1)?.online, { message: '送出者被斷線' }).toBe(2)

  const longest = '測'.repeat(500)
  alice.say(longest)
  await expect.poll(() => bob.heard(longest)?.user).toBe('Alice')
  expect(bob.heard('過大的訊息')).toBeUndefined()
})

test('Host 標頭格式錯誤的連線不會害其他人進不來', async ({ connect, connectHostile }) => {
  await connectHostile('/_ws?name=Mallory', '[')
  const newcomer = await connect('Newcomer')
  await expect.poll(() => newcomer.messages.some(m => m.online)).toBe(true)
})

test('同一個 IP 最多 10 個連線，偽造標頭也無法繞過', async ({ connect }) => {
  const ip = '203.0.113.7'
  const guests = await Promise.all(Array.from({ length: 10 }, (_, i) => connect(`Guest ${i}`, { ip })))
  await expect.poll(() => guests.every(g => g.messages.length > 0)).toBe(true)

  for (const sameIp of [ip, `198.51.100.9, ${ip}`, `::ffff:${ip}`]) {
    const extra = await connect('Extra', { ip: sameIp })
    await expect.poll(extra.errorCode, { message: sameIp }).toBe('ip_limit')
  }
  const other = await connect('Other', { ip: '203.0.113.8' })
  await expect.poll(() => other.messages.at(-1)?.online).toBe(11)
  expect(JSON.stringify([...guests, other].map(c => c.messages))).not.toContain('203.0.113')

  guests[0]!.ws.close()
  await expect.poll(() => other.messages.at(-1)?.online).toBe(10)
  const next = await connect('Next', { ip })
  await expect.poll(() => next.messages.at(-1)?.online).toBe(11)
})

test('同一段 IPv6 /64 視為同一個來源', async ({ connect }) => {
  const guests = await Promise.all(Array.from({ length: 10 }, (_, i) => connect(`Guest ${i}`, { ip: `2001:db8:0:1::${i + 1}` })))
  await expect.poll(() => guests.every(g => g.messages.length > 0)).toBe(true)
  const extra = await connect('Extra', { ip: '2001:0DB8:0000:0001:aaaa:bbbb:cccc:dddd' })
  await expect.poll(extra.errorCode).toBe('ip_limit')
  const other = await connect('Other', { ip: '2001:db8:0:2::1' })
  await expect.poll(() => other.messages.at(-1)?.online).toBe(11)
})

test('閒置休眠後仍能聊天，被拒絕的冒名者不能發言也看不到訊息', async ({ connect, connectHostile }) => {
  test.setTimeout(60_000)
  const [alice, bob] = [await connect('Alice'), await connect('Bob')]
  const impostor = await connectHostile('/_ws?name=Alice&client=evil')
  await expect.poll(impostor.received).toContain('name_taken')
  const ip = '203.0.113.7'
  const guests = await Promise.all(Array.from({ length: 10 }, (_, i) => connect(`Guest ${i}`, { ip })))
  await expect.poll(() => guests.every(g => g.messages.length > 0)).toBe(true)

  await new Promise(resolve => setTimeout(resolve, 20_000)) // Cloudflare 閒置 10 秒後才會休眠
  impostor.send(chat('我是假的 Alice'))
  alice.say('休眠後的訊息')
  await expect.poll(() => bob.heard('休眠後的訊息')?.user).toBe('Alice')
  bob.say('回覆')
  await expect.poll(() => alice.heard('回覆')?.user).toBe('Bob')
  expect(bob.heard('我是假的 Alice')).toBeUndefined()
  expect(impostor.received()).not.toContain('休眠後的訊息')

  const extra = await connect('Extra', { ip })
  await expect.poll(extra.errorCode, { message: 'IP 限制在休眠後仍有效' }).toBe('ip_limit')
})
