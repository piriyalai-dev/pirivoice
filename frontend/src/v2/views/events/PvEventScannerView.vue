<script setup lang="ts">
import jsQR from 'jsqr'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { checkInRegistration, getEvent } from '@/services/event'
import type { CheckInResult, Event } from '@/types/event'
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvField from '@/v2/primitives/PvField.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import { extractEventError } from './eventPresentation'

type CameraState = 'idle' | 'starting' | 'live' | 'denied' | 'unsupported'
type ScanMode = 'scan' | 'code'

const SCAN_INTERVAL_MS = 250
const SAME_TOKEN_COOLDOWN_MS = 3000
const MAX_SCAN_DIM = 640

const route = useRoute()
const router = useRouter()

const eventId = computed(() => Number(route.params.id))
const event = ref<Event | null>(null)
const mode = ref<ScanMode>('scan')
const cameraState = ref<CameraState>('idle')
const cameraError = ref('')
const manualToken = ref('')
const submitting = ref(false)
const lastResult = ref<{
  kind: 'success' | 'duplicate' | 'error'
  message: string
  detail?: string
} | null>(null)

const videoEl = ref<HTMLVideoElement | null>(null)
let canvasEl: HTMLCanvasElement | null = null
let stream: MediaStream | null = null
let rafId: number | null = null
let alive = true
let cameraAttempt = 0
let lastScanAt = 0
let lastToken = ''
let lastTokenAt = 0

function stopCamera() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
  if (stream) {
    stream.getTracks().forEach((t) => t.stop())
    stream = null
  }
  if (videoEl.value) {
    videoEl.value.srcObject = null
  }
  if (cameraState.value === 'live' || cameraState.value === 'starting') {
    cameraState.value = 'idle'
  }
}

async function submitToken(rawToken: string) {
  const token = rawToken.trim()
  if (!token || submitting.value) return
  if (!Number.isInteger(eventId.value) || eventId.value <= 0) return

  submitting.value = true
  try {
    const res: CheckInResult = await checkInRegistration(eventId.value, { token })
    const name = res.user_name || `#${res.registration_id}`
    if (res.already_checked_in) {
      lastResult.value = {
        kind: 'duplicate',
        message: `เช็กอินไว้แล้ว: ${name}`,
      }
    } else {
      lastResult.value = {
        kind: 'success',
        message: `เช็กอินสำเร็จ: ${name}`,
      }
      if (mode.value === 'code') manualToken.value = ''
    }
  } catch (err) {
    lastResult.value = {
      kind: 'error',
      message: extractEventError(err, 'รหัสบัตรไม่ถูกต้องหรือไม่ตรงกับกิจกรรมนี้'),
    }
  } finally {
    submitting.value = false
  }
}

function tick(now: number) {
  if (!alive || mode.value !== 'scan' || cameraState.value !== 'live') return
  rafId = requestAnimationFrame(tick)

  if (now - lastScanAt < SCAN_INTERVAL_MS || submitting.value) return
  const video = videoEl.value
  if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return
  }

  lastScanAt = now
  const scale = Math.min(1, MAX_SCAN_DIM / Math.max(video.videoWidth, video.videoHeight))
  const w = Math.max(1, Math.round(video.videoWidth * scale))
  const h = Math.max(1, Math.round(video.videoHeight * scale))
  if (!canvasEl) canvasEl = document.createElement('canvas')
  canvasEl.width = w
  canvasEl.height = h
  const ctx = canvasEl.getContext('2d', { willReadFrequently: true })
  if (!ctx) return

  ctx.drawImage(video, 0, 0, w, h)
  const imgData = ctx.getImageData(0, 0, w, h)
  const decoded = jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' })
  if (decoded?.data) {
    const code = decoded.data.trim()
    if (code && (code !== lastToken || now - lastTokenAt > SAME_TOKEN_COOLDOWN_MS)) {
      lastToken = code
      lastTokenAt = now
      void submitToken(code)
    }
  }
}

async function startCamera(autoFallback: boolean) {
  if (cameraState.value === 'starting') return

  if (!navigator.mediaDevices?.getUserMedia) {
    cameraState.value = 'unsupported'
    cameraError.value = 'เบราว์เซอร์นี้ไม่รองรับกล้อง หรือหน้านี้ไม่ได้เปิดผ่าน HTTPS'
    if (autoFallback) mode.value = 'code'
    return
  }

  const attempt = ++cameraAttempt
  cameraState.value = 'starting'
  cameraError.value = ''
  try {
    const acquired = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    })
    if (!alive || attempt !== cameraAttempt) {
      acquired.getTracks().forEach((t) => t.stop())
      return
    }
    stream = acquired
    mode.value = 'scan'
    await nextTick()
    if (!alive || attempt !== cameraAttempt) {
      acquired.getTracks().forEach((t) => t.stop())
      stream = null
      return
    }
    if (videoEl.value) {
      videoEl.value.srcObject = acquired
      await videoEl.value.play().catch(() => undefined)
    }
    cameraState.value = 'live'
    rafId = requestAnimationFrame(tick)
  } catch (err) {
    if (!alive || attempt !== cameraAttempt) return
    cameraState.value = 'denied'
    cameraError.value =
      err instanceof Error && err.name === 'NotAllowedError'
        ? 'ยังไม่ได้อนุญาตให้ใช้กล้อง — กด "เปิดกล้องอีกครั้ง" แล้วเลือกอนุญาต หรือกรอกรหัสบัตรด้านล่าง'
        : 'เปิดกล้องไม่สำเร็จ — ใช้ช่องกรอกรหัสบัตรด้านล่างแทนได้'
    if (autoFallback) mode.value = 'code'
  }
}

function enterCodeMode() {
  cameraAttempt++
  if (cameraState.value === 'live' || cameraState.value === 'starting') {
    stopCamera()
  }
  mode.value = 'code'
}

function closeScanner() {
  stopCamera()
  void router.push({ name: 'event-management' })
}

onMounted(async () => {
  alive = true
  if (Number.isInteger(eventId.value) && eventId.value > 0) {
    try {
      event.value = await getEvent(eventId.value)
    } catch {
      /* optional title */
    }
  }
  void startCamera(true)
})

onBeforeUnmount(() => {
  alive = false
  cameraAttempt++
  stopCamera()
})
</script>

<template>
  <div class="pv-scanner-overlay" role="dialog" aria-modal="true" aria-label="สแกน QR เช็กอิน">
    <header class="pv-scanner-head">
      <div class="grow">
        <b>สแกนบัตรเช็กอิน</b>
        <small v-if="event">{{ event.title }}</small>
      </div>
      <button
        type="button"
        class="pv-scanner-close"
        aria-label="ปิดหน้าสแกน"
        data-testid="close-scanner-btn"
        @click="closeScanner"
      >
        <PvIcon name="x" />
      </button>
    </header>

    <main class="pv-scanner-body">
      <div v-if="mode === 'scan'" class="pv-video-frame">
        <video ref="videoEl" autoplay muted playsinline class="pv-video" />
        <p v-if="cameraState === 'starting'" class="pv-cam-status" role="status">
          กำลังเปิดกล้อง…
        </p>
        <button
          type="button"
          class="light pv-switch-mode"
          data-testid="switch-manual-code-btn"
          @click="enterCodeMode"
        >
          กรอกรหัสบัตรเอง
        </button>
      </div>

      <section v-else class="paper pv-manual-card">
        <h3>กรอกรหัสบัตรเช็กอิน</h3>
        <PvNote v-if="cameraError" variant="private">{{ cameraError }}</PvNote>
        <form class="pv-manual-form" @submit.prevent="submitToken(manualToken)">
          <PvField
            id="manual-checkin-token"
            v-model="manualToken"
            label="รหัสบัตร (เช่น PIRI-EVT1:...)"
            placeholder="วางหรือพิมพ์รหัสบัตร"
            :disabled="submitting"
          />
          <div class="row sp">
            <button
              type="button"
              class="light"
              data-testid="retry-camera-btn"
              @click="startCamera(false)"
            >
              เปิดกล้องอีกครั้ง
            </button>
            <button
              type="submit"
              class="primary"
              :disabled="!manualToken.trim() || submitting"
              data-testid="submit-manual-token"
            >
              {{ submitting ? 'กำลังตรวจสอบ…' : 'เช็กอิน' }}
            </button>
          </div>
        </form>
      </section>

      <section
        v-if="lastResult"
        class="paper pv-result-bar"
        :class="`pv-result-${lastResult.kind}`"
        role="status"
        data-testid="scan-result"
      >
        <b>{{ lastResult.message }}</b>
        <small v-if="lastResult.detail">{{ lastResult.detail }}</small>
      </section>
    </main>
  </div>
</template>

<style scoped>
.pv-scanner-overlay {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: #101319;
  color: #fff;
  display: flex;
  flex-direction: column;
}

.pv-scanner-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
}

.pv-scanner-head small {
  display: block;
  color: rgba(255, 255, 255, 0.72);
}

.pv-scanner-close {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
}

.pv-scanner-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 16px;
  padding: 16px;
  overflow-y: auto;
}

.pv-video-frame {
  width: 100%;
  max-width: 480px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.pv-video {
  width: 100%;
  max-height: 55vh;
  border-radius: 14px;
  background: #000;
  object-fit: cover;
}

.pv-cam-status {
  color: rgba(255, 255, 255, 0.8);
}

.pv-manual-card {
  width: 100%;
  max-width: 480px;
  color: var(--pv-ink);
}

.pv-manual-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 10px;
}

.pv-result-bar {
  width: 100%;
  max-width: 480px;
  color: var(--pv-ink);
}

.pv-result-success {
  border-left: 4px solid var(--pv-green);
}

.pv-result-duplicate {
  border-left: 4px solid #b45309;
}

.pv-result-error {
  border-left: 4px solid var(--pv-red);
}
</style>
