import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, expect, it, vi } from 'vitest'
import api from '@/services/api'
import { useAuthStore } from '@/stores/auth'
import { DEFAULT_ISSUE_IMAGE_LIMITS, type Issue, type IssueImage } from '@/types/issue'
import { FIXTURE_QUEUE_ISSUES } from '@/v2/fixtures/receivedQueueReference'
import PvIssueDetailView from '@/v2/views/issues/PvIssueDetailView.vue'

vi.mock('@/services/api', () => ({
  default: {
    get: vi.fn<typeof api.get>(),
    post: vi.fn<typeof api.post>(),
    patch: vi.fn<typeof api.patch>(),
    delete: vi.fn<typeof api.delete>(),
  },
}))
vi.mock('@/utils/imageCompress', async (original) => ({
  ...(await original<typeof import('@/utils/imageCompress')>()),
  compressImage: async (file: File) => file,
}))

const pending = FIXTURE_QUEUE_ISSUES.find((item) => item.id === 109)!
const assigned = FIXTURE_QUEUE_ISSUES.find((item) => item.id === 103)!
const cleanup: Array<() => void> = []
afterEach(() => {
  cleanup.splice(0).forEach((fn) => fn())
  document.body.innerHTML = ''
  vi.resetAllMocks()
})

async function detail(
  seed: Issue,
  role = 'class_president',
  id = 11,
  grade = 'ม.4',
  initialImages: IssueImage[] = [],
  maxProgress = 3,
) {
  const issue = structuredClone(seed)
  const images: IssueImage[] = [...initialImages]
  const limits = { ...DEFAULT_ISSUE_IMAGE_LIMITS, max_progress: maxProgress }
  const path = '/api/issues/' + issue.id
  vi.mocked(api.get).mockImplementation(async (url) => {
    if (url === '/api/issues/' + issue.id) return structuredClone(issue)
    if (url === '/api/issues/' + issue.id + '/images')
      return structuredClone({ items: images, limits })
    return { bookmarked: false, bookmark_id: null }
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { name: 'issue-detail', path: '/app/issues/:id', component: PvIssueDetailView },
      ...['received-issues', 'my-issues', 'board-detail'].map((name) => ({
        name,
        path: '/' + name + '/:id?',
        component: { template: '<div />' },
      })),
    ],
  })
  await router.push('/app/issues/' + issue.id + '?from=received&q=test&page=2')
  const pinia = createPinia()
  const permissions = role === 'student' ? [] : ['RECEIVE_ISSUES']
  const is_admin = role === 'admin'
  useAuthStore(pinia).setUser({
    id,
    username: 'user',
    first_name: null,
    full_name: null,
    is_admin,
    must_change_password: false,
    permissions,
    roles: [
      {
        role,
        room_id: 41,
        room_name: 'ม.4/1',
        level: grade,
        staff_level: role === 'teacher' ? grade : null,
        is_admin,
        permissions,
        responsibilities: [],
        student_no: null,
        first_name: null,
      },
    ],
  })
  const app = mount(PvIssueDetailView, {
    attachTo: document.body,
    global: { plugins: [pinia, router] },
  })
  cleanup.push(() => app.unmount())
  await flushPromises()
  return { issue, images, limits, router, path }
}

function element<T extends HTMLElement = HTMLInputElement>(selector: string) {
  const node = document.querySelector<T>(selector)
  if (!node) throw new Error('Missing ' + selector)
  return node
}
function button(label: string) {
  return Array.from(document.querySelectorAll('button')).find(
    (el) => el.textContent?.trim() === label,
  )
}
async function click(label: string) {
  const target = button(label)
  expect(target).toBeDefined()
  expect(target!.disabled).toBe(false)
  target!.click()
  await flushPromises()
}
async function fill(selector: string, value: string) {
  const input = element(selector)
  input.value = value
  input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
  await flushPromises()
}

it('รับเรื่องด้วยค่าเริ่มต้นสามวันและอ่านสถานะใหม่', async () => {
  const { issue, path } = await detail(pending)
  await click('รับเรื่องและตั้งเวลา')
  expect(element('#days').value).toBe('3')
  Object.assign(issue, { current_assignee_id: 11, status: 'in_progress' })
  await click('ยืนยันรับเรื่อง')
  expect(api.post).toHaveBeenCalledWith(path + '/accept', { estimated_days: 3 })
  expect(api.get).toHaveBeenCalledWith(path, { noCache: true })
  expect(button('รับเรื่องและตั้งเวลา')).toBeUndefined()
  expect(button('ส่งต่อ')).toBeDefined()
})

it.each([
  'class_president',
  'vice_reception',
  'level_president',
  'teacher',
  'council_member',
  'admin',
])('รับเรื่องในขอบเขตของ %s และห้ามรับเรื่องตัวเอง', async (role) => {
  const { issue, router } = await detail(pending, role)
  expect(button('รับเรื่องและตั้งเวลา')).toBeDefined()
  expect(button('ยกเลิกเรื่อง')).toBeUndefined()
  Object.assign(issue, { reporter_id: 11, id: 110 })
  await router.push('/app/issues/110?from=received')
  await flushPromises()
  expect(element('.ticketTitle').textContent).toBe(issue.title)
  expect(button('รับเรื่องและตั้งเวลา')).toBeUndefined()
  expect(button('ปฏิเสธ')).toBeUndefined()
  expect(button('ยกเลิกเรื่อง')).toBeDefined()
})

it('ผู้แจ้งยกเลิกได้โดยไม่ต้องกรอกเหตุผล และไม่มีสิทธิ์จัดการ', async () => {
  const { path } = await detail(assigned, 'student', 22)
  expect(button('ปิดเรื่อง')).toBeUndefined()
  expect(button('แก้ไขเรื่อง')).toBeDefined()
  await click('ยกเลิกเรื่อง')
  element('[data-testid=confirm-cancel]').click()
  await flushPromises()
  expect(api.post).toHaveBeenCalledWith(path + '/cancel', { reason: undefined })
})

it.each([
  ['teacher', 'ม.4', true, false],
  ['teacher', 'ม.5', false, false],
  ['level_president', 'ม.4', false, false],
  ['council_member', 'ม.4', false, true],
  ['teacher_council', 'ม.4', false, true],
  ['admin', 'ม.4', true, true],
] as const)(
  'เรื่องของผู้รับคนอื่น %s %s แยกสิทธิ์จัดการและเผยแพร่',
  async (role, grade, manage, approve) => {
    await detail(
      { ...assigned, current_level: 'council', requested_destination: 'talk' },
      role,
      60,
      grade,
    )
    expect(Boolean(button('ปิดเรื่อง'))).toBe(manage)
    expect(Boolean(button('ตรวจคำขอเผยแพร่'))).toBe(approve)
    expect(document.querySelector('input[type=file]')).toBeNull()
    expect(button('ส่งต่อ')).toBeUndefined()
  },
)

it.each([0, 366, 1.5])('ไม่รับเวลาที่ผิดช่วงหรือเป็นทศนิยม %s', async (days) => {
  await detail(pending)
  await click('รับเรื่องและตั้งเวลา')
  await fill('#days', String(days))
  expect(button('ยืนยันรับเรื่อง')?.disabled).toBe(true)
  expect(api.post).not.toHaveBeenCalled()
})

it.each([1, 365])('รับและปรับจำนวนวัน %i', async (days) => {
  const { issue, path } = await detail(pending)
  await click('รับเรื่องและตั้งเวลา')
  await fill('#days', String(days))
  Object.assign(issue, {
    status: 'in_progress',
    current_assignee_id: 11,
    countdown: assigned.countdown,
  })
  await click('ยืนยันรับเรื่อง')
  expect(api.post).toHaveBeenCalledWith(path + '/accept', { estimated_days: days })
  element('[aria-label="แก้เวลานับถอยหลัง"]').click()
  await flushPromises()
  expect(element('#days').value).toBe('3')
  await fill('#days', '2.5')
  expect(button('บันทึกเวลา')?.disabled).toBe(true)
  await fill('#days', String(days))
  await click('บันทึกเวลา')
  expect(api.patch).toHaveBeenCalledWith(path + '/countdown', { estimated_days: days })
})

it('เพิ่มขั้นตอนแล้วติ๊กได้ทางเดียว', async () => {
  const { path, issue } = await detail(assigned)
  await fill('#stepText', '  ทดสอบ  ')
  await fill('.opscard .label + input', ' รอบที่ 2 ')
  issue.steps!.push({ ...issue.steps![1]!, id: 3, step_title: 'ทดสอบ' })
  await click('เพิ่ม')
  expect(api.post).toHaveBeenCalledWith(path + '/steps', {
    step_title: 'ทดสอบ',
    step_detail: 'รอบที่ 2',
  })
  const boxes = () => Array.from(document.querySelectorAll<HTMLInputElement>('.step input'))
  expect(boxes()).toHaveLength(3)
  expect(boxes()[0]?.disabled).toBe(true)
  issue.steps![2]!.is_completed = true
  boxes()[2]!.click()
  await flushPromises()
  expect(api.patch).toHaveBeenCalledWith(path + '/steps/3/complete')
  expect(boxes()[2]?.checked).toBe(true)
  expect(boxes()[2]?.disabled).toBe(true)
  boxes()[2]!.click()
  expect(api.patch).toHaveBeenCalledTimes(1)
  expect(button('ยกเลิกขั้นตอน')).toBeUndefined()
})

it.each([
  ['room', 'level', 'class_president'],
  ['level', 'council', 'level_president'],
] as const)(
  'ส่งต่อ %s ไป %s แล้วอ่านอย่างเดียวและกลับคิวเดิม',
  async (current_level, next, role) => {
    const { issue, path, router } = await detail({ ...assigned, current_level }, role)
    await click('ส่งต่อ')
    await fill('#reason', ' เกินขอบเขต ')
    Object.assign(issue, {
      current_level: next,
      status: 'escalated',
      current_assignee_id: null,
      current_assignee_name: null,
    })
    await click('ยืนยันส่งต่อ')
    expect(api.post).toHaveBeenCalledWith(path + '/escalate', { reason: 'เกินขอบเขต' })
    expect(element('.note').textContent).toContain(next === 'level' ? 'ประธานระดับ' : 'สภานักเรียน')
    expect(button('ปิดเรื่อง')).toBeUndefined()
    expect(button('รับเรื่องและตั้งเวลา')).toBeUndefined()
    expect(document.querySelector('#stepText')).toBeNull()
    element('button[aria-label=ปิด]').click()
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('received-issues')
    expect(router.currentRoute.value.query).toEqual({ q: 'test', page: '2' })
  },
)

it('สภาปิดเรื่องจากระดับสูงสุดและไม่ส่งต่ออีก', async () => {
  const { issue, path } = await detail({ ...assigned, current_level: 'council' }, 'council_member')
  expect(button('ส่งต่อ')).toBeUndefined()
  await click('ปิดเรื่อง')
  await fill('#reason', 'สำเร็จ')
  issue.status = 'resolved'
  await click('ยืนยันปิดเรื่อง')
  expect(api.post).toHaveBeenCalledWith(path + '/resolve', { reason: 'สำเร็จ' })
  expect(button('ปิดเรื่อง')).toBeUndefined()
  expect(document.body.textContent).toContain('สิ้นสุดแล้ว')
})

it('ปฏิเสธต้องมีเหตุผลแม้เป็นผู้ดูแล', async () => {
  const { issue, path } = await detail(assigned, 'admin', 60)
  await click('ปฏิเสธ')
  await fill('#reason', '  ')
  expect(button('ยืนยันปฏิเสธ')?.disabled).toBe(true)
  expect(api.post).not.toHaveBeenCalled()
  await fill('#reason', ' ส่งซ้ำ ')
  issue.status = 'rejected'
  await click('ยืนยันปฏิเสธ')
  expect(api.post).toHaveBeenCalledWith(path + '/cancel', { reason: 'ส่งซ้ำ' })
  expect(button('ปฏิเสธ')).toBeUndefined()
})

it.each(['talk', 'vote', 'normal'] as const)(
  'เปลี่ยนปลายทางเป็น %s และแสดงผลจากเซิร์ฟเวอร์',
  async (destination) => {
    const toRoom = destination === 'normal'
    const { issue, path } = await detail(
      toRoom ? { ...assigned, current_level: 'council', requested_destination: 'vote' } : assigned,
      toRoom ? 'council_member' : 'vice_reception',
    )
    element('[aria-label="เปลี่ยนปลายทาง"]').click()
    await flushPromises()
    expect(button('ยืนยันเปลี่ยนปลายทาง')?.disabled).toBe(true)
    await fill('#destination', destination)
    Object.assign(issue, {
      requested_destination: destination,
      current_level: toRoom ? 'room' : 'council',
      current_assignee_id: null,
      status: 'pending',
    })
    await click('ยืนยันเปลี่ยนปลายทาง')
    expect(api.patch).toHaveBeenCalledWith(path + '/destination', {
      requested_destination: destination,
    })
    expect(button('ปิดเรื่อง')).toBeUndefined()
    expect(element('.note').textContent).toContain('ยังไม่รับ')
  },
)

it('บอร์ดโหวตต้องมี 2–10 ตัวเลือกไม่ซ้ำกัน', async () => {
  await detail(
    { ...pending, requested_destination: 'vote', current_level: 'council' },
    'council_member',
  )
  await click('ตรวจคำขอเผยแพร่')
  for (const text of ['', '1\n ', '1\n1', Array.from({ length: 11 }, (_, i) => i).join('\n')]) {
    await fill('#choices', text)
    expect(button('อนุมัติและเผยแพร่')?.disabled).toBe(true)
  }
  await fill('#choices', Array.from({ length: 10 }, (_, i) => i).join('\n'))
  expect(button('อนุมัติและเผยแพร่')?.disabled).toBe(false)
})

it.each(['talk', 'vote'] as const)(
  'สภาอนุมัติ %s ก่อนรับงาน ใช้ข้อความเดิม ปิดทันที เปิดโพสต์ได้',
  async (board_type) => {
    const { issue, path, router } = await detail(
      { ...pending, requested_destination: board_type, current_level: 'council' },
      'council_member',
    )
    await click('ตรวจคำขอเผยแพร่')
    expect(element('#publicTitle').readOnly).toBe(true)
    expect(element('#publicTitle').value).toBe(issue.title)
    expect(element('#publicText').readOnly).toBe(true)
    expect(element('#publicText').value).toBe(issue.description)
    expect(document.body.textContent).toContain('ไม่คัดลอกรูปแนบ')
    expect(document.body.textContent).toContain('ปิดเรื่องทันที (resolved)')
    expect(Boolean(document.querySelector('#choices'))).toBe(board_type === 'vote')
    if (board_type === 'vote') await fill('#choices', ' ใช่ \n ไม่ ')
    element('#allowCm').click()
    await flushPromises()
    Object.assign(issue, { status: 'resolved', published_board_id: 99 })
    vi.mocked(api.post).mockResolvedValue({ board_id: 99, status: 'approved' })
    await click('อนุมัติและเผยแพร่')
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(api.post).toHaveBeenCalledWith(path + '/approve-to-public', {
      board_type,
      allow_comments: board_type === 'vote',
      ...(board_type === 'vote' ? { vote_choices: ['ใช่', 'ไม่'] } : {}),
    })
    expect(button('ตรวจคำขอเผยแพร่')).toBeUndefined()
    await click('เปิดโพสต์ที่อนุมัติแล้ว')
    expect(router.currentRoute.value.name).toBe('board-detail')
    expect(router.currentRoute.value.params.id).toBe('99')
  },
)

it('กันรับซ้ำระหว่างส่งและรีเฟรชเมื่อผู้อื่นรับไปแล้ว', async () => {
  const { issue } = await detail(pending)
  let fail!: (error: Error) => void
  vi.mocked(api.post).mockImplementationOnce(
    () =>
      new Promise((_resolve, reject) => {
        fail = reject
      }),
  )
  await click('รับเรื่องและตั้งเวลา')
  const submit = button('ยืนยันรับเรื่อง')!
  submit.click()
  submit.click()
  await flushPromises()
  expect(submit.disabled).toBe(true)
  expect(api.post).toHaveBeenCalledTimes(1)
  Object.assign(issue, {
    current_assignee_id: 42,
    current_assignee_name: 'ผู้รับใหม่',
    status: 'in_progress',
  })
  fail(new Error('มีคนรับแล้ว'))
  await flushPromises()
  expect(element('[role=alert]').textContent).toContain('มีคนรับแล้ว')
  expect(element('.note').textContent).toContain('ผู้รับใหม่')
  expect(button('รับเรื่องและตั้งเวลา')).toBeUndefined()
})

it('อัปโหลด progress เฉพาะช่องที่เหลือ ลองใหม่เมื่อผิดพลาด ลบเฉพาะรูปของตน', async () => {
  const photo: IssueImage = {
    id: 'img1',
    issue_id: assigned.id,
    kind: 'progress',
    uploaded_by: 22,
    bytes: 10,
    width: 10,
    height: 10,
    receipt: null,
    created_at: assigned.created_at,
    url: '/full',
    thumb_url: '/thumb',
  }
  const { images, path } = await detail(assigned, 'class_president', 11, 'ม.4', [photo], 2)
  const input = element('input[type=file]')
  const file = new File(['image'], 'progress.png', { type: 'image/png' })
  Object.defineProperty(input, 'files', { value: [file, file] })
  input.dispatchEvent(new Event('change'))
  await flushPromises()
  expect(document.body.textContent).toContain('แนบได้สูงสุด 1 รูป')
  vi.mocked(api.post).mockRejectedValueOnce(new Error('ไฟล์ส่งไม่สำเร็จ'))
  await click('อัปโหลดรูปความคืบหน้า')
  expect(document.body.textContent).toContain('ไฟล์ส่งไม่สำเร็จ')
  images.push({ ...photo, id: 'img2', uploaded_by: 11 })
  await click('ลองอัปโหลดอีกครั้ง')
  const calls = vi.mocked(api.post).mock.calls
  expect(calls).toHaveLength(2)
  const [url, form] = calls[1]!
  expect(url).toBe(path + '/images')
  expect((form as FormData).get('kind')).toBe('progress')
  expect((form as FormData).getAll('files')).toEqual([file])
  expect(document.querySelector('input[type=file]')).toBeNull()
  expect(document.querySelectorAll('[aria-label^=ลบรูปความคืบหน้า]')).toHaveLength(1)
  await click('ลบรูป')
  images.pop()
  await click('ยืนยันลบรูป')
  expect(api.delete).toHaveBeenCalledWith(path + '/images/img2')
  expect(button('ลบรูป')).toBeUndefined()
  expect(document.querySelector('input[type=file]')).toBeTruthy()
})

it('โหลดสถานะหลังบันทึกไม่สำเร็จ ลองอ่านใหม่โดยไม่ส่งซ้ำ', async () => {
  const { issue } = await detail(assigned)
  await click('ปิดเรื่อง')
  vi.mocked(api.get).mockRejectedValueOnce(new Error('อ่านสถานะไม่ได้'))
  issue.status = 'resolved'
  await click('ยืนยันปิดเรื่อง')
  expect(document.body.textContent).toContain('อ่านสถานะไม่ได้')
  expect(button('ปิดเรื่อง')).toBeUndefined()
  element('.empty button').click()
  await flushPromises()
  expect(api.post).toHaveBeenCalledTimes(1)
  expect(document.body.textContent).toContain('สิ้นสุดแล้ว')
})

it('จำกัดรูปความคืบหน้าไม่เกินสามแม้ server ตั้งค่าสูงกว่า', async () => {
  const { limits } = await detail(assigned, 'class_president', 11, 'ม.4', [], 5)
  expect(limits.max_progress).toBe(5)
  expect(document.body.textContent).toContain('รูปความคืบหน้า (0/3)')
})
