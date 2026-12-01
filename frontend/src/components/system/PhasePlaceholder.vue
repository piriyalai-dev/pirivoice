<script setup lang="ts">
/** แท็บที่ยังไม่เปิดใน Phase 1–2 — ข้อความนิ่ง บอกว่าจะมีอะไรในอนาคต (ไม่ใช่หน้า "พัง") */
defineProps<{ icon: string; title: string; description: string }>()
</script>

<template>
  <div class="rounded-2xl border border-line bg-surface p-10 text-center">
    <div class="mb-3 text-4xl text-ink-3"><i :class="['bi', icon]"></i></div>
    <h2 class="mb-1 text-base font-bold text-ink-1">{{ title }}</h2>
    <p class="mx-auto max-w-md text-sm leading-relaxed text-ink-2">{{ description }}</p>
    <p class="mt-3 text-xs text-ink-3">จะเปิดใช้งานในเฟสถัดไป</p>
  </div>
</template>
