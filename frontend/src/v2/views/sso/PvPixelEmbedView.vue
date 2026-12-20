<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { requestPixelTicket } from '@/services/sso'
import PvButton from '@/v2/primitives/PvButton.vue'

const READY_TIMEOUT_MS = 8000
const TICKET_TIMEOUT_MS = 5000
const REAUTH_MAX = 2
const REAUTH_WINDOW_MS = 30000

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const iframeSrc = ref('')
const loading = ref(true) // full overlay — รอ ticket + PIXEL_READY
const fallbackBar = ref(false) // 8 วิไม่มี PIXEL_READY → แถบ "ลองโหลดใหม่"
const error = ref('') // ticket ล้ม / reauth หมดครั้ง
const expectedPixelOrigin = ref('') // ตรวจ event.origin ได้หลังได้ ticket
const iframeEl = ref<HTMLIFrameElement | null>(null)

const reauthAttempts = ref(0)
const reauthWindowStart = ref(0)
let requestId = 0
let reauthPending = false
let readyTimer: ReturnType<typeof setTimeout> | null = null

// ⚠️ default = '/' (Smart Landing ของ Pixel) — student → /e/{slug}, admin/designer/staff → /admin
function safeNext(raw: unknown): string {
  const v = Array.isArray(raw) ? raw[0] : raw
  if (typeof v !== 'string') return '/'
  if (!v.startsWith('/') || v.startsWith('//') || v.includes('\\')) return '/'
  return v
}

// ห่อ request ด้วย timeout — กันเน็ตหลุดแล้ว promise ค้างตลอดกาล
function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms)
    p.then(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (e) => {
        clearTimeout(timer)
        reject(e)
      },
    )
  })
}

async function requestTicket() {
  return withTimeout(requestPixelTicket(), TICKET_TIMEOUT_MS, 'หมดเวลาการเชื่อมต่อ')
}

function startReadyTimer() {
  clearReadyTimer()
  readyTimer = setTimeout(() => {
    loading.value = false
    fallbackBar.value = true
  }, READY_TIMEOUT_MS)
}

function clearReadyTimer() {
  if (readyTimer !== null) {
    clearTimeout(readyTimer)
    readyTimer = null
  }
}

async function boot() {
  const id = ++requestId
  reauthPending = false
  clearReadyTimer()
  iframeSrc.value = ''
  expectedPixelOrigin.value = ''
  loading.value = true
  fallbackBar.value = false
  error.value = ''
  const next = safeNext(route.query.next)

  // 🔴 ไม่มีเน็ต → แสดง error แทน (ถ้าเปิด iframe ตรง ๆ จะติดหน้าขาวเมื่อ Pixel ไม่ถูกแคช)
  if (navigator.onLine === false) {
    error.value = 'ไม่มีการเชื่อมต่ออินเทอร์เน็ต'
    loading.value = false
    return
  }

  try {
    const { ticket, redirect_origin } = await requestTicket()
    if (id !== requestId) return
    expectedPixelOrigin.value = redirect_origin
    iframeSrc.value = `${redirect_origin}/auth/sso-callback?ticket=${encodeURIComponent(ticket)}&next=${encodeURIComponent(next)}`
    startReadyTimer()
  } catch (e) {
    if (id !== requestId) return
    error.value = e instanceof Error ? e.message : 'ไม่สามารถเชื่อมต่อได้ กรุณาลองใหม่'
    loading.value = false
  }
}

async function reauth(nextRaw?: unknown) {
  if (reauthPending || error.value) return
  // จำกัด retry ≤ 2 ครั้งภายใน 30 วิ (กัน loop ไม่จบ)
  const now = Date.now()
  if (now - reauthWindowStart.value > REAUTH_WINDOW_MS) {
    reauthWindowStart.value = now
    reauthAttempts.value = 0
  }
  if (reauthAttempts.value >= REAUTH_MAX) {
    error.value = 'การเชื่อมต่อขัดข้อง กรุณาลองใหม่อีกครั้ง'
    loading.value = false
    fallbackBar.value = false
    return
  }
  reauthAttempts.value += 1
  const id = ++requestId
  reauthPending = true
  clearReadyTimer()

  try {
    const { ticket, redirect_origin } = await requestTicket()
    if (id !== requestId) return
    expectedPixelOrigin.value = redirect_origin
    const next = safeNext(nextRaw)
    iframeSrc.value = `${redirect_origin}/auth/sso-callback?ticket=${encodeURIComponent(ticket)}&next=${encodeURIComponent(next)}`
    loading.value = true
    fallbackBar.value = false
    startReadyTimer()
  } catch {
    if (id !== requestId) return
    error.value = 'ไม่สามารถเชื่อมต่อได้ กรุณาลองใหม่'
    loading.value = false
    fallbackBar.value = false
  } finally {
    if (id === requestId) reauthPending = false
  }
}

function goHome() {
  router.replace({ name: 'home' })
}

// 🔴 รับ postMessage จาก Pixel (child) — parent จัดการ nav/logout/re-auth
//    กันไม่ให้ Pixel เปิด PIRIvoice ซ้อนใน iframe
function onMessage(event: MessageEvent) {
  const msg = event.data as { type?: string; next?: unknown } | null
  if (!msg || typeof msg.type !== 'string') return
  // ⚠️ ตรวจ origin ก่อนเสมอ — ห้ามรับข้อความจาก origin อื่น (กัน iframe ปลอมสวม)
  if (!expectedPixelOrigin.value || event.origin !== expectedPixelOrigin.value) return
  // รับเฉพาะ message จาก iframe ของเรา
  if (!iframeEl.value || event.source !== iframeEl.value.contentWindow) return

  switch (msg.type) {
    case 'PIXEL_READY':
      clearReadyTimer()
      loading.value = false
      fallbackBar.value = false
      break
    case 'PIXEL_EXIT':
      router.replace({ name: 'home' })
      break
    case 'PIXEL_LOGOUT':
      authStore.logout()
      router.replace({ name: 'login' })
      break
    case 'PIXEL_REAUTH':
      void reauth(msg.next)
      break
  }
}

onMounted(() => {
  window.addEventListener('message', onMessage)
  void boot()
})

onUnmounted(() => {
  requestId++
  clearReadyTimer()
  window.removeEventListener('message', onMessage)
})
</script>

<template>
  <main class="pixel-embed">
    <iframe
      v-if="iframeSrc"
      v-show="!error"
      ref="iframeEl"
      :src="iframeSrc"
      title="ระบบแปรอักษร"
      allow="screen-wake-lock; fullscreen; clipboard-write"
      referrerpolicy="no-referrer"
    />

    <div v-if="error" class="pixel-status">
      <p role="alert">{{ error }}</p>
      <div class="row">
        <PvButton @click="boot">ลองใหม่</PvButton>
        <PvButton variant="textbtn" @click="goHome">กลับหน้าหลัก</PvButton>
      </div>
    </div>

    <div v-else-if="loading" class="pixel-status">
      <p role="status">กำลังเชื่อมต่อระบบแปรอักษร…</p>
      <PvButton variant="textbtn" @click="goHome">กลับหน้าหลัก</PvButton>
    </div>

    <div v-else-if="fallbackBar" class="pixel-fallback row">
      <span class="grow" role="status">โหลดนานกว่าปกติ</span>
      <PvButton @click="boot">ลองโหลดใหม่</PvButton>
      <PvButton variant="textbtn" @click="goHome">กลับหน้าหลัก</PvButton>
    </div>
  </main>
</template>

<style scoped>
.pixel-embed {
  position: relative;
  width: 100%;
  height: 100dvh;
}
iframe {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}
.pixel-status {
  position: absolute;
  inset: 0;
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 12px;
  padding: 20px;
  background: var(--pv-bg);
  text-align: center;
}
.pixel-fallback {
  position: absolute;
  inset: 0 0 auto;
  padding: 8px 12px;
  flex-wrap: wrap;
  background: var(--pv-bg);
}
</style>
