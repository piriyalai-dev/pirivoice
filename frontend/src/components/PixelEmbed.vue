<!-- eslint-disable vue/multi-word-component-names -- ชื่อตาม spec (embed Pixel ใน iframe) -->
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { requestPixelTicket } from '@/services/sso';

// ปลายทาง Pixel — มาจาก build arg (แยก staging/production) · ใช้ตอน offline fallback (ไม่ได้ ticket)
const PIXEL_ORIGIN = import.meta.env.VITE_PIXEL_ORIGIN || 'https://pixel.pirivoice.com';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();

const iframeSrc = ref('');
const loading = ref(true);
const iframeEl = ref<HTMLIFrameElement | null>(null);

// ⚠️ default = '/' (Smart Landing ของ Pixel) — student → /e/{slug}, admin/designer/staff → /admin
function safeNext(raw: unknown): string {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (typeof v !== 'string') return '/';
  if (!v.startsWith('/') || v.startsWith('//') || v.includes('\\')) return '/';
  return v;
}

async function boot() {
  loading.value = true;
  const next = safeNext(route.query.next);

  // 🔴 จุด 2 (offline): ไม่มีเน็ต → อย่ายิง ticket (จะ error) — เปิด iframe ตรง ๆ
  //    ให้ Pixel อ่าน cache offline เอง
  if (navigator.onLine === false) {
    iframeSrc.value = `${PIXEL_ORIGIN}/e`;
    loading.value = false;
    return;
  }

  try {
    const { ticket, redirect_origin } = await requestPixelTicket();
    iframeSrc.value = `${redirect_origin}/auth/sso-callback?ticket=${encodeURIComponent(ticket)}&next=${encodeURIComponent(next)}`;
  } catch {
    // 🔴 จุด 2: ticket error/เน็ตหลุด → fallback เปิด iframe ตรง ๆ (ไม่ติดหน้า error)
    iframeSrc.value = `${PIXEL_ORIGIN}/e`;
  } finally {
    loading.value = false;
  }
}

// 🔴 จุด 3: รับ postMessage จาก Pixel (child) — parent จัดการ nav/logout/re-auth
//    กันไม่ให้ Pixel เปิด PIRIvoice ซ้อนใน iframe
function onMessage(event: MessageEvent) {
  const msg = event.data as { type?: string; next?: string } | null;
  if (!msg || typeof msg.type !== 'string') return;
  // รับเฉพาะ message จาก iframe ของเรา (กัน cross-origin อื่นสวม)
  if (iframeEl.value && event.source !== iframeEl.value.contentWindow) return;

  switch (msg.type) {
    case 'PIXEL_EXIT':
      router.replace({ name: 'home' });
      break;
    case 'PIXEL_LOGOUT':
      authStore.logout();
      router.replace({ name: 'login' });
      break;
    case 'PIXEL_REAUTH': {
      const next = safeNext(msg.next);
      window.location.replace(`/app/sso/pixel?next=${encodeURIComponent(next)}`);
      break;
    }
  }
}

onMounted(() => {
  window.addEventListener('message', onMessage);
  void boot();
});

onUnmounted(() => {
  window.removeEventListener('message', onMessage);
});
</script>

<template>
  <div class="h-[100dvh] w-full bg-canvas">
    <div v-if="loading" class="flex h-full flex-col items-center justify-center gap-4 text-center">
      <i class="bi bi-arrow-repeat animate-spin text-4xl text-brand"></i>
      <p class="text-sm text-ink-2">กำลังเชื่อมต่อระบบแปรอักษร…</p>
    </div>

    <iframe
      v-else
      ref="iframeEl"
      :src="iframeSrc"
      class="h-full w-full border-0"
      title="ระบบแปรอักษร"
      allow="screen-wake-lock; fullscreen"
      referrerpolicy="no-referrer"
    />
  </div>
</template>
