<!-- eslint-disable vue/multi-word-component-names -- ชื่อตาม spec (embed Pixel ใน iframe) -->
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { requestPixelTicket } from '@/services/sso'
import AppButton from '@/components/ui/AppButton.vue'

// ปลายทาง Pixel — มาจาก build arg (แยก staging/production) · ใช้ตอน offline fallback
const PIXEL_ORIGIN = import.meta.env.VITE_PIXEL_ORIGIN || 'https://pixel.pirivoice.com'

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
  clearReadyTimer()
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
    expectedPixelOrigin.value = redirect_origin
    iframeSrc.value = `${redirect_origin}/auth/sso-callback?ticket=${encodeURIComponent(ticket)}&next=${encodeURIComponent(next)}`
    startReadyTimer()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'ไม่สามารถเชื่อมต่อได้ กรุณาลองใหม่'
    loading.value = false
  }
}

async function reauth(nextRaw?: unknown) {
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

  try {
    const { ticket, redirect_origin } = await requestTicket()
    expectedPixelOrigin.value = redirect_origin
    const next = safeNext(nextRaw)
    iframeSrc.value = `${redirect_origin}/auth/sso-callback?ticket=${encodeURIComponent(ticket)}&next=${encodeURIComponent(next)}`
    loading.value = true
    fallbackBar.value = false
    startReadyTimer()
  } catch {
    error.value = 'ไม่สามารถเชื่อมต่อได้ กรุณาลองใหม่'
    loading.value = false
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
  if (iframeEl.value && event.source !== iframeEl.value.contentWindow) return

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
  clearReadyTimer()
  window.removeEventListener('message', onMessage)
})
</script>

<template>
  <div class="relative h-[100dvh] w-full bg-canvas">
    <iframe
      v-if="iframeSrc"
      ref="iframeEl"
      :src="iframeSrc"
      class="block h-full w-full border-0"
      title="ระบบแปรอักษร"
      allow="screen-wake-lock; fullscreen; clipboard-write"
      referrerpolicy="no-referrer"
    />

    <!-- ❌ ticket ล้ม / reauth หมดครั้ง / ไม่มีเน็ต -->
    <div
      v-if="error"
      class="flex h-full flex-col items-center justify-center gap-4 px-6 text-center"
    >
      <i class="bi bi-wifi-off text-4xl text-ink-3" aria-hidden="true"></i>
      <p class="text-sm text-ink-1">{{ error }}</p>
      <div class="flex items-center gap-2">
        <AppButton variant="secondary" @click="boot">ลองใหม่</AppButton>
        <AppButton variant="text" @click="goHome">← กลับหน้าหลัก</AppButton>
      </div>
    </div>

    <!-- ⏳ Loading overlay — รอ PIXEL_READY (ปิดทันทีเมื่อได้รับ) -->
    <div
      v-if="loading && !error"
      class="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-canvas text-center"
    >
      <i class="bi bi-arrow-repeat animate-spin text-4xl text-brand" aria-hidden="true"></i>
      <p class="text-sm text-ink-2">กำลังเชื่อมต่อระบบแปรอักษร…</p>
      <AppButton variant="text" @click="goHome">← กลับหน้าหลัก</AppButton>
    </div>

    <!-- 🚧 8 วิไม่มี PIXEL_READY → แถบเล็กด้านบน (กันผู้ใช้ติดหน้าขาว) -->
    <div
      v-if="fallbackBar && !loading"
      class="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-surface/95 px-3 py-2 backdrop-blur"
    >
      <span class="text-xs text-ink-2">โหลดนานกว่าปกติ?</span>
      <div class="flex items-center gap-1">
        <AppButton variant="secondary" size="sm" @click="boot">ลองโหลดใหม่</AppButton>
        <AppButton variant="text" size="sm" @click="goHome">← กลับหน้าหลัก</AppButton>
      </div>
    </div>
  </div>
</template>
