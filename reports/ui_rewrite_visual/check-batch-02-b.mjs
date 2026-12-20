import assert from 'node:assert/strict'
import { chromium } from '../../frontend/node_modules/playwright/index.mjs'

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:5176').origin
const picture = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+WgZcAAAAASUVORK5CYII=',
  'base64',
)
const sentAt = '2026-12-21T09:00:00+07:00'
const user = { id: 41, username: 'boards-probe', full_name: 'ผู้ทดสอบบอร์ด', is_admin: false,
  permissions: [], roles: [], account_type: 'student', must_change_password: false }
const items = Array.from({ length: 20 }, (_, index) => ({
  id: 71 + index, board_type: index === 1 ? 'vote' : 'talk',
  title: index === 1 ? 'บาส · เปิดโหวต' : 'บาส · โพสต์ ' + (index + 1),
  description: 'ข้อความประกอบการทดสอบหน้าเว็บ', cover_image_url: null, source_issue_id: null,
  author_id: 88, author_name: 'เพื่อนนักเรียน', is_anonymous: false, comment_count: 0, view_count: 0,
  status: 'active', tags: [], total_votes: 2, created_at: sentAt,
}))
items[0].cover_image = {
  id: 'sample-board-cover', owner_type: 'board', owner_id: 71, kind: 'cover',
  url: '/api/media/file/sample-board-cover?variant=full',
  thumb_url: '/api/media/file/sample-board-cover?variant=thumb',
  width: 1, height: 1, bytes: picture.length, created_at: sentAt,
}
const envelope = (items, total = items.length, page = 1, pageSize = 20) =>
  ({ items, total, page, page_size: pageSize, pages: Math.ceil(total / pageSize) })
const detail = (board) => ({
  ...board, allow_comments: board.board_type !== 'vote', cover_editable: false,
  my_vote_choice_id: null, comments: [],
  choices: board.board_type === 'vote'
    ? [{ id: 42, choice_text: 'สนาม A', description: null, image_url: null, sort_order: 0, vote_count: 2 }]
    : [],
})
const browser = await chromium.launch()
const forbidden = /\/src\/(layouts|components|views)\/|\/(MainLayout|PiriBoards|BoardDetail|NewSuggestion|Home|AppButton|ImagePicker)-[^/]+\.js$/
const viewport = (width, height) => ({ width, height })

async function setup(dimensions, loggedIn = true) {
  const ctx = await browser.newContext({ viewport: dimensions, serviceWorkers: 'block' })
  if (loggedIn) {
    await ctx.addInitScript(() => {
      localStorage.setItem('access_token', 'batch-02-b-http-probe')
      Object.defineProperty(navigator, 'share', { value: async () => {} })
    })
  }
  const page = await ctx.newPage()
  const calls = []
  const errors = []
  const scripts = []
  let voted = false
  let uploads = 0
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (request.resourceType() === 'script' || request.resourceType() === 'stylesheet')
      scripts.push(new URL(request.url()).pathname)
  })
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const method = request.method()
    const headers = { 'access-control-allow-origin': base,
      'access-control-allow-headers': 'Authorization, Content-Type, Cache-Control, Pragma',
      'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS' }
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers })
    calls.push({ method, path, query: Object.fromEntries(url.searchParams), body: request.postData(),
      authenticated: Boolean(request.headers().authorization) })
    const reply = (json, status = 200) => route.fulfill({ json, status, headers })
    if (path === '/api/media/file/sample-board-cover')
      return route.fulfill({ contentType: 'image/png', body: picture, headers })
    if (path === '/api/auth/me') return reply(user)
    if (path === '/api/notifications/unread-count') return reply({ counts: {}, total: 0 })
    if (path === '/api/notifications/stream')
      return route.fulfill({ contentType: 'text/event-stream', body: ': mock\n\n', headers })
    if (path === '/api/notifications/read') return reply({ updated: 0 })
    if (path === '/api/home/summary') return reply({ announcements: [], closing_soon_events: [],
      unvoted_boards: [], pending_on_me: [] })
    if (path === '/api/events/public') return reply(envelope([]))
    if (path === '/api/bookmarks' && method === 'GET') return reply(envelope([], 0, 1, 100))
    if (path === '/api/bookmarks/status') return reply({ bookmarked: false, bookmark_id: null })
    if (path === '/api/bookmarks' && method === 'POST') return reply({
      id: 633, entity_id: 71, entity_type: 'board', title: items[0].title, excerpt: null,
      created_at: sentAt, is_deleted_source: false,
    }, 201)
    if (path === '/api/boards') {
      const filtered = items.filter(item =>
        (!url.searchParams.has('q') || item.title.includes(url.searchParams.get('q'))) &&
        (!url.searchParams.has('board_type') || item.board_type === url.searchParams.get('board_type')),
      )
      if (url.searchParams.has('board_type'))
        return reply(envelope(filtered))
      const offset = Number(url.searchParams.get('offset') ?? 0)
      if (offset > 0) return reply(envelope([{ ...items[0], id: 91, title: 'บาส · หน้าสอง' }], 21, 2))
      return reply(envelope(filtered, url.searchParams.get('q') === 'บาส' ? 21 : filtered.length))
    }
    if (path === '/api/boards/suggestions') return reply({
      id: 505, board_type: 'suggestion', title: 'เพิ่มม้านั่ง', created_at: sentAt,
    }, 201)
    if (path === '/api/media/board/505') {
      uploads += 1
      return uploads === 1 ? reply({ detail: 'อัปโหลดรูปไม่สำเร็จ' }, 500)
        : reply({ items: [], limits: { max_per_owner: 1, max_per_request: 3, size_limit_mb: 10 } })
    }
    if (path === '/api/boards/505') return reply(detail({ ...items[0], id: 505,
      board_type: 'suggestion', title: 'เพิ่มม้านั่ง' }))
    if (path === '/api/boards/71/reaction') {
      const { reaction_type } = JSON.parse(request.postData())
      return reply({ target_type: 'board', target_id: 71, my_reaction: reaction_type,
        reaction_count: 1, reaction_counts: { [reaction_type]: 1 } })
    }
    if (path === '/api/boards/71/share') return reply({ board_id: 71, share_count: 1 })
    if (path === '/api/boards/72/vote') {
      assert.equal(voted, false)
      voted = true
      return reply({ board_id: 72, vote_id: 1, choice_id: 42, choice_text: 'สนาม A', status: 'ok' })
    }
    const match = /^\/api\/(?:v1\/public\/)?boards\/(\d+)$/.exec(path)
    if (match) {
      const board = items.find(item => item.id === Number(match[1]))
      if (!board) return reply({ detail: 'ไม่พบโพสต์' }, 404)
      const result = detail(board)
      if (board.id === 72 && voted) {
        result.total_votes = 3
        result.choices[0].vote_count = 3
        result.my_vote_choice_id = 42
      }
      return reply(result)
    }
    return reply({ detail: 'Unmapped browser probe endpoint' }, 404)
  })
  return { ctx, page, calls, errors, scripts }
}

try {
  for (const size of [viewport(390, 844), viewport(1366, 768)]) {
    const { ctx, page, calls, errors, scripts } = await setup(size)
    await page.goto(base + '/app/boards?q=บาส')
    await page.locator('#main .post').first().waitFor()
    await page.locator('#main .post button[aria-label=บันทึก]:enabled').first().waitFor()
    assert.equal(await page.locator('#main .post').count(), 20)
    assert.equal(calls.filter(call => call.path === '/api/boards').length, 1)
    assert.equal(calls.filter(call => call.path === '/api/bookmarks').length, 1)
    assert.deepEqual(calls.filter(call => /\/api\/(?:boards\/\d+|bookmarks\/status)/.test(call.path)), [])

    await page.getByRole('button', { name: 'ถัดไป' }).click()
    await page.getByText('บาส · หน้าสอง').waitFor()
    assert(calls.some(call => call.path === '/api/boards' && call.query.offset === '20'))
    await page.getByRole('button', { name: 'ก่อนหน้า' }).click()
    await page.getByText(items[10].title, { exact: true }).waitFor()
    const title = page.getByText(items[10].title, { exact: true })
    await title.scrollIntoViewIfNeeded()
    const before = await page.evaluate(() => scrollY)
    assert(before > 0)
    await title.click()
    await page.getByRole('dialog', { name: 'โพสต์' }).getByText(items[10].title, { exact: true }).waitFor()
    await page.getByRole('button', { name: 'ปิด', exact: true }).click()
    await page.waitForURL(url => url.pathname === '/app/boards' && url.searchParams.get('q') === 'บาส')
    await page.waitForFunction(expected => Math.abs(scrollY - expected) <= 2, before)
    assert.equal(await page.locator('#pv-board-search').inputValue(), 'บาส')

    const first = page.locator('#main .post').first()
    await first.locator('.gallery img').waitFor()
    assert.match(await first.locator('.gallery img').getAttribute('src'), /variant=thumb$/)
    assert.equal(await first.locator('.gallery .counter').count(), 0)
    await first.locator('.gallery .big').click()
    assert.match(await page.locator('.overlay img').getAttribute('src'), /variant=full$/)
    await page.getByRole('button', { name: 'ปิดภาพ' }).click()

    await first.getByRole('button', { name: 'บันทึก', exact: true }).click()
    await first.getByRole('button', { name: 'บันทึก', pressed: true }).waitFor()
    const reactions = { like: 'ถูกใจ', love: 'รักเลย', haha: 'ฮ่า ๆ', wow: 'ว้าว', sad: 'เศร้า' }
    for (const label of Object.values(reactions)) {
      await first.getByRole('button', { name: 'ตัวเลือกโพสต์' }).click()
      const menu = page.getByRole('dialog', { name: 'ตัวเลือกโพสต์' })
      await menu.getByRole('button', { name: label, exact: true }).click()
      await menu.waitFor({ state: 'hidden' })
    }
    assert.deepEqual(calls.filter(call => call.path === '/api/boards/71/reaction')
      .map(call => JSON.parse(call.body).reaction_type), Object.keys(reactions))
    await first.getByRole('button', { name: 'แชร์', exact: true }).click()
    await first.getByRole('button', { name: 'แชร์', exact: true }).getByText('1').waitFor()
    assert.equal(calls.filter(call => call.path === '/api/boards/71/share').length, 1)

    await page.getByRole('button', { name: 'โหวต', exact: true }).click()
    const pollLink = page.getByRole('button', { name: 'ดูรายละเอียดโหวต' })
    await pollLink.click()
    const dialog = page.getByRole('dialog', { name: 'โพสต์' })
    await dialog.getByRole('button', { name: 'สนาม A' }).click()
    assert.equal(calls.filter(call => call.path === '/api/boards/72/vote').length, 0)
    await dialog.getByRole('button', { name: 'ยืนยันโหวต' }).click()
    await dialog.getByText('โหวตแล้ว', { exact: true }).waitFor()
    assert.equal(calls.filter(call => call.path === '/api/boards/72/vote').length, 1)
    assert.equal(calls.find(call => call.path === '/api/boards/72/vote').body, '{"choice_id":42}')
    await page.getByRole('button', { name: 'ปิด', exact: true }).click()
    await page.waitForURL(url => url.pathname === '/app/boards' && url.searchParams.get('board_type') === 'vote')

    await page.getByRole('button', { name: 'เขียนโพสต์' }).click()
    await page.getByLabel('หัวข้อ').fill('เพิ่มม้านั่ง')
    await page.getByLabel('ข้อความ', { exact: true }).fill('หน้าอาคารเรียน')
    await page.locator('input[type=file]').setInputFiles({ name: 'bench.png', mimeType: 'image/png', buffer: picture })
    await page.getByRole('button', { name: 'ดูตัวอย่าง' }).click()
    await page.getByRole('button', { name: 'เผยแพร่โพสต์', exact: true }).click()
    await page.getByRole('button', { name: 'ลองอัปโหลดรูปอีกครั้ง' }).click()
    await page.waitForURL('**/app/boards/505')
    await dialog.getByText('เพิ่มม้านั่ง', { exact: true }).waitFor()
    assert.equal(calls.filter(call => call.path === '/api/boards/suggestions').length, 1)
    assert.equal(calls.filter(call => call.path === '/api/media/board/505').length, 2)

    await page.goto(base + '/app/home')
    const homeTitle = page.locator('#main .post .title').nth(10)
    await homeTitle.scrollIntoViewIfNeeded()
    const homeY = await page.evaluate(() => scrollY)
    assert(homeY > 0)
    await homeTitle.click()
    await dialog.getByText(items[10].title, { exact: true }).waitFor()
    await page.getByRole('button', { name: 'ปิด', exact: true }).click()
    await page.waitForURL('**/app/home')
    await page.waitForFunction(expected => Math.abs(scrollY - expected) <= 2, homeY)
    await page.locator('#main .post .title').first().click()
    await dialog.getByText(items[0].title, { exact: true }).waitFor()
    await page.getByRole('button', { name: 'ปิด', exact: true }).click()
    await page.waitForURL('**/app/home')
    await page.locator(size.width === 390 ? 'header button[aria-label="ค้นหา"]' : 'header .finder').click()
    await page.locator('#query').fill('บาส')
    await page.locator('#results .linkrow').filter({ hasText: items[0].title }).first().click()
    await dialog.getByText(items[0].title, { exact: true }).waitFor()

    assert.deepEqual(scripts.filter(path => forbidden.test(path)), [])
    assert.deepEqual(errors, [])
    console.log(JSON.stringify({ width: size.width, openingList: 1, openingBookmarkCollection: 1,
      openingPerCardRequests: 0, restoredScrollY: before, reactionTypes: Object.keys(reactions), voteWrites: 1, suggestionWrites: 1,
      coverUploads: 2, legacyModuleRequests: 0, pageErrors: errors, homeAndGlobalSearch: 'v2 detail' }))
    await ctx.close()
  }

  const { ctx, page, calls, errors, scripts } = await setup(viewport(390, 844), false)
  await page.goto(base + '/boards/71?source=share#comments')
  await page.getByText(items[0].title, { exact: true }).waitFor()
  assert.equal(calls.filter(call => call.path === '/api/v1/public/boards/71' && !call.authenticated).length, 1)
  assert.deepEqual(calls.filter(call => call.path.startsWith('/api/bookmarks') || call.path.startsWith('/api/boards')), [])
  assert.equal(await page.getByRole('button', { name: 'บันทึก', exact: true }).count(), 0)
  const link = await page.getByRole('link', { name: 'เข้าสู่ระบบ', exact: true }).getAttribute('href')
  assert.equal(new URL(link, base).searchParams.get('redirect'), '/app/boards/71?source=share#comments')
  assert.deepEqual(scripts.filter(path => forbidden.test(path)), [])
  assert.deepEqual(errors, [])
  console.log('Guest: single public detail GET, no private board or bookmark requests, query/hash preserved.')
  await ctx.close()
} finally {
  await browser.close()
}
