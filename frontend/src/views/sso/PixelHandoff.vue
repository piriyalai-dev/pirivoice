<!-- eslint-disable vue/multi-word-component-names -- ชื่อตาม spec (หน้า handoff SSO) -->
<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { requestPixelTicket } from '@/services/sso';

const route = useRoute();
const router = useRouter();

const state = ref<'loading' | 'error'>('loading');
const errorMessage = ref('');

/**
 * ปลายทางฝั่ง Pixel — รับเฉพาะ relative path ปลอดภัย
 * (ขึ้นต้น '/' · ไม่ใช่ '//' · ไม่มี '\') — ไม่งั้น default เป็น '/' (หน้า smart landing ของ Pixel)
 * ⚠️ ปลายทางจริง (router guard ภายใน) จะถูก Pixel validate ซ้ำอีกชั้น — นี่คือด่านกัน open redirect ฝั่งเรา
 */
function safeNext(raw: unknown): string {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (typeof v !== 'string') return '/';
  if (!v.startsWith('/') || v.startsWith('//') || v.includes('\\')) return '/';
  return v;
}

async function handoff() {
  state.value = 'loading';
  errorMessage.value = '';
  try {
    const { ticket, redirect_origin } = await requestPixelTicket();
    const next = safeNext(route.query.next);
    // ⚠️ ปลายทางคนละ origin → ต้อง location.replace ไม่ใช่ router.push
    window.location.replace(
      `${redirect_origin}/auth/sso-callback?ticket=${encodeURIComponent(ticket)}&next=${encodeURIComponent(next)}`,
    );
  } catch (e) {
    state.value = 'error';
    errorMessage.value =
      typeof e === 'string'
        ? e
        : e instanceof Error
          ? e.message
          : 'ไม่สามารถเชื่อมต่อได้ กรุณาลองใหม่';
  }
}

function goHome() {
  router.replace({ name: 'home' });
}

onMounted(handoff);
</script>

<template>
  <div class="flex min-h-[60vh] flex-col items-center justify-center px-6 py-12 text-center">
    <template v-if="state === 'loading'">
      <i class="bi bi-arrow-repeat animate-spin text-5xl text-brand"></i>
      <p class="mt-5 text-lg font-bold text-stone-900">กำลังพาไปยังระบบแปรอักษร…</p>
      <p class="mt-1 text-sm text-stone-500">กรุณารอสักครู่</p>
    </template>

    <template v-else>
      <i class="bi bi-exclamation-triangle-fill text-5xl text-amber-500"></i>
      <p class="mt-5 text-lg font-bold text-stone-900">ไม่สามารถเชื่อมต่อได้</p>
      <p class="mt-1 max-w-sm text-sm text-stone-500">{{ errorMessage }}</p>
      <div class="mt-6 flex gap-3">
        <button
          type="button"
          class="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-strong"
          @click="handoff"
        >
          ลองใหม่
        </button>
        <button
          type="button"
          class="rounded-xl border border-stone-200 bg-white px-5 py-2.5 text-sm font-bold text-stone-700 transition-colors hover:bg-stone-50"
          @click="goHome"
        >
          กลับหน้าหลัก
        </button>
      </div>
    </template>
  </div>
</template>
