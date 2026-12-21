import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createIssue, uploadIssueImages } from '@/services/issue'
import { useAuthStore } from '@/stores/auth'
import { DEFAULT_ISSUE_IMAGE_LIMITS, type Issue, type IssueLevel } from '@/types/issue'
import PvIssueNewView from '@/v2/views/issues/PvIssueNewView.vue'

vi.mock('@/services/issue', () => ({
  createIssue: vi.fn<typeof createIssue>(),
  uploadIssueImages: vi.fn<typeof uploadIssueImages>(),
}))

const issue = { id: 33, title: 'พัดลมชำรุด' } as Issue
const created = vi.mocked(createIssue)
const uploaded = vi.mocked(uploadIssueImages)
const response = { items: [], limits: DEFAULT_ISSUE_IMAGE_LIMITS }
const title = '   พัดลมชำรุด   '
const description = '  ขอความช่วยเหลือที่ห้อง  '
const sizeLimit = DEFAULT_ISSUE_IMAGE_LIMITS.size_limit_mb * 1024 * 1024
const Stub = defineComponent({ render: () => h('div') })
const cleanups: Array<() => void> = []

async function setup(query = '', role = 'student') {
  const pinia = createPinia()
  const auth = useAuthStore(pinia)
  auth.setToken('issue-test-token')
  auth.setUser({
    id: 21,
    username: 'test-student',
    full_name: 'นักเรียนทดสอบ',
    first_name: 'นักเรียน',
    is_admin: false,
    permissions: [],
    must_change_password: false,
    roles: [
      {
        role,
        room_id: 41,
        room_name: 'ม.4/1',
        student_no: 1,
        first_name: 'นักเรียน',
        level: 'ม.4',
        staff_level: null,
        is_admin: false,
        permissions: [],
        responsibilities: [],
      },
    ],
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/app/issues/new', name: 'new-issue', component: PvIssueNewView },
      { path: '/app/issues/mine', name: 'my-issues', component: Stub },
      { path: '/app/issues/:id', name: 'issue-detail', component: Stub },
    ],
  })
  await router.push(`/app/issues/new${query}`)
  const wrapper = mount(RouterView, {
    attachTo: document.body,
    global: { plugins: [pinia, router] },
  })
  cleanups.push(() => wrapper.unmount())
  async function click(label: string) {
    const button = wrapper.findAll('button').find((item) => item.text() === label)
    expect(button).toBeDefined()
    await button?.trigger('click')
  }
  async function pickImages(files: File[]) {
    const input = wrapper.get('input[multiple]')
    Object.defineProperty(input.element, 'files', { configurable: true, value: files })
    await input.trigger('change')
  }
  const send = () => wrapper.get('form').trigger('submit')
  return { wrapper, router, click, pickImages, send, auth }
}

function makeImage(name: string, size = 2, type = 'image/png') {
  return new File([new Uint8Array(size)], name, { type })
}

function unload() {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  created.mockResolvedValue(issue)
  uploaded.mockResolvedValue(response)
})

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup()
})

describe('v2 issue wizard', () => {
  const categories = [
    ['เสนอความคิดเห็น', 'วิชาการ', 'suggestion', 'academic'],
    ['เสนอความคิดเห็น', 'ปฏิคม', 'suggestion', 'reception'],
    ['เสนอความคิดเห็น', 'กิจกรรม', 'suggestion', 'activity'],
    ['เสนอความคิดเห็น', 'วินัย', 'suggestion', 'discipline'],
    ['เสนอความคิดเห็น', 'ประชาธิปไตย', 'suggestion', 'democracy'],
    ['สุขภาวะทางกายและใจ', 'สุขภาวะทางกาย', 'wellbeing', 'physical_health'],
    ['สุขภาวะทางกายและใจ', 'สุขภาวะทางใจ', 'wellbeing', 'mental_health'],
    ['แจ้งเหตุ', 'ร้องทุกข์', 'report', 'complaint'],
    ['แจ้งเหตุ', 'ร้องเรียน', 'report', 'grievance'],
  ] as const
  const cases = categories.flatMap((category) =>
    (['normal', 'talk', 'vote'] as const).map((dest) => [...category, dest] as const),
  )

  it.each(cases)(
    'sends %s / %s (%s / %s) to %s',
    async (mainLabel, subLabel, main, sub, destination) => {
      const { wrapper, send } = await setup(`?dest=${destination}`)
      await wrapper
        .findAll('.choice')
        .find((button) => button.get('b').text() === mainLabel)
        ?.trigger('click')
      await wrapper
        .findAll('.subpick')
        .find((button) => button.get('b').text() === subLabel)
        ?.trigger('click')
      await wrapper.get('#it').setValue(title)
      await wrapper.get('#ib').setValue(description)
      await wrapper.get('#ia').setValue(true)
      await send()
      expect(wrapper.get<HTMLSelectElement>('#dest').element.value).toBe(destination)
      await send()
      await flushPromises()
      expect(created).toHaveBeenCalledExactlyOnceWith({
        main_category: main,
        category: sub,
        title: title.trim(),
        description: description.trim(),
        requested_destination: destination,
        is_anonymous: true,
      })
      expect(uploaded).not.toHaveBeenCalled()
      expect(wrapper.get('[role="status"]').text()).toContain('#33')
      expect(unload()).toBe(false)
    },
  )

  it('preserves entries, selected files and anonymity when going back and changing destination', async () => {
    const { wrapper, click, pickImages, send } = await setup('?dest=talk')
    await wrapper.get('.choice:nth-of-type(3)').trigger('click')
    await wrapper.get('.subpick:first-child').trigger('click')
    await wrapper.get('#it').setValue('   ')
    await wrapper.get('#ib').setValue('เนื้อหา')
    await send()
    expect(wrapper.get('[role="alert"]').text()).toContain('หัวข้อ')
    expect(document.activeElement?.id).toBe('it')
    await wrapper.get('#it').setValue(title)
    await wrapper.get('#ib').setValue(description)
    await wrapper.get('#ia').setValue(true)
    await pickImages([makeImage('evidence.png')])
    await send()
    await wrapper.get('#dest').setValue('vote')
    expect(wrapper.get('.note.private').text()).toContain('บอร์ดโหวต')
    expect(wrapper.text()).toContain('ซ่อนชื่อผู้แจ้ง')
    expect(wrapper.text()).toContain('ความคิดเห็นแสดงชื่อจริง')
    expect(wrapper.text()).toContain('evidence.png')
    await click('ย้อนกลับ')
    expect(wrapper.get<HTMLInputElement>('#it').element.value).toBe(title)
    expect(wrapper.get<HTMLTextAreaElement>('#ib').element.value).toBe(description)
    expect(wrapper.get<HTMLInputElement>('#ia').element.checked).toBe(true)
    await click('เปลี่ยน')
    await wrapper.get('.choice:nth-of-type(1)').trigger('click')
    await wrapper.get('.subpick:nth-child(3)').trigger('click')
    expect(wrapper.text()).toContain('evidence.png')
    await send()
    expect(wrapper.get<HTMLSelectElement>('#dest').element.value).toBe('vote')
    await send()
    expect(created).toHaveBeenCalledWith(
      expect.objectContaining({
        main_category: 'suggestion',
        category: 'activity',
        requested_destination: 'vote',
      }),
    )
  })

  it('restores a scoped draft and guards unload and route changes', async () => {
    const key = 'piri_v2_issue_draft_21'
    sessionStorage.setItem('piri_v2_issue_draft_22', JSON.stringify({ v: 1, title: 'ต่างบัญชี' }))
    const first = await setup('?dest=normal')
    expect(unload()).toBe(false)
    await first.wrapper.get('.choice:nth-of-type(3)').trigger('click')
    await first.wrapper.get('.subpick:first-child').trigger('click')
    await first.wrapper.get('#it').setValue(title)
    await first.wrapper.get('#ib').setValue(description)
    await first.pickImages([makeImage('local.png')])
    expect(unload()).toBe(true)
    expect(JSON.parse(sessionStorage.getItem(key) ?? '{}')).toMatchObject({ title, description })
    cleanups.pop()?.()

    const { wrapper, router } = await setup('?dest=talk&source=sheet#step2')
    expect(wrapper.text()).toContain('กู้ร่างแล้ว')
    expect(wrapper.text()).not.toContain('local.png')
    expect(wrapper.get<HTMLInputElement>('#it').element.value).toBe(title)
    expect(wrapper.get('h1').text()).toBe('ขอเปิดพูดคุย')
    expect(unload()).toBe(true)
    const leave = router.push({ name: 'my-issues' })
    await flushPromises()
    const dialogButton = (label: string) =>
      [...document.querySelectorAll<HTMLButtonElement>('dialog button')].find(
        (button) => button.textContent?.trim() === label,
      )
    expect(dialogButton('อยู่ต่อ')).toBeDefined()
    dialogButton('อยู่ต่อ')?.click()
    await leave
    expect(router.currentRoute.value.fullPath).toBe('/app/issues/new?dest=talk&source=sheet#step2')
    expect(sessionStorage.getItem(key)).not.toBeNull()

    const discard = router.push({ name: 'my-issues' })
    await flushPromises()
    expect(dialogButton('ออกจากหน้านี้')).toBeDefined()
    dialogButton('ออกจากหน้านี้')?.click()
    await discard
    expect(router.currentRoute.value.name).toBe('my-issues')
    expect(sessionStorage.getItem(key)).toBeNull()
    expect(sessionStorage.getItem('piri_v2_issue_draft_22')).not.toBeNull()
  })

  it('recovers the edited destination when reopening the same entry URL', async () => {
    const first = await setup('?dest=talk')
    await first.wrapper.get('.choice:nth-of-type(3)').trigger('click')
    await first.wrapper.get('.subpick:first-child').trigger('click')
    await first.wrapper.get('#it').setValue(title)
    await first.wrapper.get('#ib').setValue(description)
    await first.send()
    await first.wrapper.get('#dest').setValue('vote')
    cleanups.pop()?.()

    const restored = await setup('?dest=talk')
    expect(restored.wrapper.get('h1').text()).toBe('ขอเปิดโหวต')
    await restored.send()
    expect(restored.wrapper.get<HTMLSelectElement>('#dest').element.value).toBe('vote')
  })

  it('limits image selection and retries only failures against the created ID', async () => {
    const { wrapper, pickImages, send, click, router } = await setup()
    await wrapper.get('.choice:nth-of-type(3)').trigger('click')
    await wrapper.get('.subpick:first-child').trigger('click')
    await wrapper.get('#it').setValue(title)
    await wrapper.get('#ib').setValue(description)
    await pickImages([
      makeImage('large.png', sizeLimit + 1),
      makeImage('text.txt', 2, 'text/plain'),
      makeImage('one.png'),
      makeImage('two.png'),
      makeImage('three.png'),
      makeImage('four.png'),
    ])
    expect(wrapper.findAll('.thumb')).toHaveLength(3)
    expect(wrapper.get('[role="alert"]').text()).toContain('แนบได้สูงสุด 3 รูป')
    expect(wrapper.get('[role="alert"]').text()).toContain('10 MB')
    await wrapper.get('button[aria-label="เอารูป 3 ออก"]').trigger('click')
    expect(wrapper.findAll('.thumb')).toHaveLength(2)
    uploaded.mockRejectedValueOnce(new Error('รูปแรกถูกปฏิเสธ'))
    await send()
    await Promise.all([send(), send()])
    await flushPromises()
    expect(created).toHaveBeenCalledTimes(1)
    expect(
      uploaded.mock.calls.map(([id, files, kind]) => [id, files.map((file) => file.name), kind]),
    ).toEqual([
      [33, ['one.png'], 'report'],
      [33, ['two.png'], 'report'],
    ])
    expect(wrapper.text()).toContain('รูปแรกถูกปฏิเสธ')
    expect(unload()).toBe(true)
    expect(sessionStorage.getItem('piri_v2_issue_draft_21')).toBeNull()
    await click('ลองแนบรูปที่เหลืออีกครั้ง')
    await flushPromises()
    expect(created).toHaveBeenCalledTimes(1)
    expect(uploaded.mock.lastCall).toEqual([
      33,
      [expect.objectContaining({ name: 'one.png' })],
      'report',
    ])
    expect(uploaded).toHaveBeenCalledTimes(3)
    expect(unload()).toBe(false)
    await click('ดูเรื่องนี้')
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/app/issues/33')
  })

  it.each([
    ['student', null],
    ['level_president', 'level'],
    ['council_member', 'council'],
  ] as const)('keeps the normal intake level available to %s', async (role, level) => {
    const { wrapper, send } = await setup('?dest=unknown', role)
    await wrapper.get('.choice:nth-of-type(3)').trigger('click')
    await wrapper.get('.subpick:first-child').trigger('click')
    const select = wrapper.find('#issue-level')
    expect(select.exists()).toBe(Boolean(level))
    if (level) await select.setValue(level satisfies IssueLevel)
    await wrapper.get('#it').setValue(title)
    await wrapper.get('#ib').setValue(description)
    await send()
    expect(wrapper.get<HTMLSelectElement>('#dest').element.value).toBe('normal')
    await send()
    expect(created.mock.lastCall?.[0].start_level).toBe(level ?? undefined)
  })
})
