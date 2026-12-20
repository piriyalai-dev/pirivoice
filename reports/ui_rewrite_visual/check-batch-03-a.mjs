import assert from 'node:assert/strict'
import { chromium } from '../../frontend/node_modules/playwright/index.mjs'

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:5179').origin
const development = process.argv.includes('--dev')
const user = {
  id: 73,
  username: 'issue-http-probe',
  full_name: 'นักเรียนทดสอบ',
  first_name: 'นักเรียน',
  is_admin: false,
  permissions: [],
  account_type: 'student',
  must_change_password: false,
  roles: [{ role: 'student', room_id: 41, room_name: 'ม.4/1', permissions: [], responsibilities: [] }],
}
const image = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+WgZcAAAAASUVORK5CYII=',
  'base64',
)
const limits = { max_report: 3, max_progress: 3, max_per_request: 3, size_limit_mb: 10 }
const listing = { items: [], total: 0, page: 1, page_size: 20, pages: 0 }
const browser = await chromium.launch()

async function setup(viewport, login = true) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block' })
  const page = await context.newPage()
  const errors = []
  const calls = []
  const scripts = []
  const attached = []
  let rejected = false
  if (login) {
    await context.addInitScript(() => localStorage.setItem('access_token', 'issue-local-http-probe'))
  }
  page.on('pageerror', (cause) => errors.push(cause.message))
  page.on('request', (request) => {
    if (request.resourceType() === 'script' || request.resourceType() === 'stylesheet') {
      scripts.push(new URL(request.url()).pathname)
    }
  })
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const { pathname: path } = new URL(request.url())
    const method = request.method()
    const headers = {
      'access-control-allow-origin': base,
      'access-control-allow-headers': 'Authorization, Content-Type, Cache-Control, Pragma',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
    }
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers })
    const reply = (json, status = 200) => route.fulfill({ json, status, headers })
    const body = request.postData()
    calls.push({ method, path, body })
    if (path === '/api/auth/me') return reply(user)
    if (path === '/api/notifications/unread-count') return reply({ counts: {}, total: 0 })
    if (path === '/api/notifications/stream') {
      return route.fulfill({ contentType: 'text/event-stream', body: ': mock\n\n', headers })
    }
    if (path === '/api/home/summary') {
      return reply({ announcements: [], closing_soon_events: [], unvoted_boards: [], pending_on_me: [] })
    }
    if (path === '/api/boards' || path === '/api/bookmarks' || path === '/api/events/public') return reply(listing)
    if (path === '/api/issues' && method === 'POST') return reply({ id: 704, ...JSON.parse(body) })
    if (path === '/api/issues/704/images' && method === 'POST') {
      assert.match(request.headers()['content-type'], /^multipart\/form-data; boundary=/)
      assert.match(body, /name="kind"\r\n\r\nreport\r\n/)
      const filenames = [...body.matchAll(/filename="([^"]+)"/g)].map((match) => match[1])
      assert.equal(filenames.length, 1)
      const filename = filenames[0].split('.')[0]
      if (filename === 'again' && !rejected) {
        rejected = true
        return reply({ detail: 'รูปนี้แนบไม่สำเร็จ' }, 400)
      }
      assert.ok(!attached.includes(filename))
      attached.push(filename)
      return reply({ items: [], limits })
    }
    return reply({ detail: 'Unmapped browser probe endpoint' }, 404)
  })
  return { context, page, calls, scripts, errors, attached }
}

async function openCreate(page, action) {
  await page.goto(base + '/app/home#create')
  await page.getByRole('dialog', { name: 'สร้าง' }).getByRole('button', { name: action }).click()
}

try {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1366, height: 768 }]) {
    const { context, page, calls, scripts, attached, errors } = await setup(viewport)
    for (const [action, destination] of [
      [/^แจ้งเรื่อง/, 'normal'],
      [/^ขอเปิดพูดคุย/, 'talk'],
      [/^ขอเปิดโหวต/, 'vote'],
    ]) {
      await openCreate(page, action)
      await page.locator('.issue-form').waitFor()
      assert.equal(new URL(page.url()).pathname, '/app/issues/new')
      assert.equal(new URL(page.url()).searchParams.get('dest'), destination === 'normal' ? null : destination)
      if (await page.locator('#it').isVisible()) await page.getByRole('button', { name: 'เปลี่ยน', exact: true }).click()
      await page.locator('.choice').nth(2).click()
      await page.locator('.subpick').first().click()
      await page.locator('#it').fill('  พัดลมชำรุด  ')
      await page.locator('#ib').fill('  ขอให้ตรวจพัดลมที่ห้องเรียน  ')
      await page.getByRole('button', { name: 'ตรวจสอบก่อนส่ง' }).click()
      assert.equal(await page.locator('#dest').inputValue(), destination)
    }
    assert.equal(calls.filter(({ method, path }) => method === 'POST' && path.startsWith('/api/issues')).length, 0)
    await page.goto(base + '/issues/new?dest=talk&source=probe#step3')
    await page.locator('.issue-form').waitFor()
    assert.equal(new URL(page.url()).pathname + new URL(page.url()).search + new URL(page.url()).hash,
      '/app/issues/new?dest=talk&source=probe#step3')
    assert.equal(await page.locator('h1').innerText(), 'ขอเปิดพูดคุย')
    assert.equal(await page.locator('#it').inputValue(), '  พัดลมชำรุด  ')
    await page.locator('#ia').check()
    await page.getByLabel('เลือกภาพหลักฐาน').setInputFiles(['again', 'ok'].map((name) => ({
      name: name + '.png', mimeType: 'image/png', buffer: image,
    })))
    await page.getByRole('button', { name: 'ตรวจสอบก่อนส่ง' }).click()
    await page.locator('#dest').selectOption('vote')
    assert.equal(await page.locator('.thumb').count(), 2)
    await page.getByRole('button', { name: 'ส่งคำขอให้สภา' }).click()
    await page.getByText('เรื่องถูกส่งแล้ว ยังมี 1 รูปที่แนบไม่สำเร็จ').waitFor()
    assert.deepEqual(attached, ['ok'])
    await page.getByRole('button', { name: 'ลองแนบรูปที่เหลืออีกครั้ง' }).click()
    await page.getByRole('button', { name: 'แจ้งเรื่องใหม่' }).waitFor()
    const issuePosts = calls.filter(({ path, method }) => method === 'POST' && path.startsWith('/api/issues'))
    assert.deepEqual(issuePosts.map(({ path }) => path),
      ['/api/issues', '/api/issues/704/images', '/api/issues/704/images', '/api/issues/704/images'])
    assert.deepEqual(JSON.parse(issuePosts[0].body), {
      main_category: 'report', category: 'complaint', title: 'พัดลมชำรุด',
      description: 'ขอให้ตรวจพัดลมที่ห้องเรียน', requested_destination: 'vote', is_anonymous: true,
    })
    assert.deepEqual(attached, ['ok', 'again'])
    assert.equal(await page.evaluate(() => sessionStorage.getItem('piri_v2_issue_draft_73')), null)
    await openCreate(page, /^เขียนโพสต์/)
    await page.locator('.pv-suggestion').waitFor()
    assert.equal(new URL(page.url()).pathname, '/app/boards/new')
    assert.equal(await page.locator('h1').innerText(), 'เขียนโพสต์')
    assert.deepEqual(errors, [])
    const legacy = scripts.filter((path) => /\/src\/(layouts|views|components)\/|\/(MainLayout|NewIssue|NewSuggestion)-[^/]+\.js$/.test(path))
    assert.deepEqual(legacy, [])
    if (development) {
      await Promise.all([
        page.waitForRequest((request) => new URL(request.url()).pathname === '/src/views/issues/NewIssue.vue'),
        page.goto(base + '/app/issues/new?ui=legacy&dest=vote'),
      ])
      await page.locator('html[data-ui=legacy]').waitFor({ state: 'attached' })
    }
    console.log(`${viewport.width}×${viewport.height}: create entrances 3/3, deep link + draft, create 1×, upload 3× (one retry), suggestion opening, zero legacy modules in v2 and zero page errors`)
    await context.close()
  }

  const { context, page, calls } = await setup({ width: 390, height: 844 }, false)
  const path = '/app/issues/new?dest=talk&source=probe#step2'
  await page.goto(base + path)
  await page.waitForURL((url) => url.pathname === '/login')
  assert.equal(new URL(page.url()).pathname, '/login')
  assert.equal(new URL(page.url()).searchParams.get('redirect'), path)
  assert.deepEqual(calls.filter((call) => call.path.startsWith('/api/issues')), [])
  console.log('Unauthenticated direct URL redirects to login with query and fragment intact')
  await context.close()
} finally {
  await browser.close()
}
