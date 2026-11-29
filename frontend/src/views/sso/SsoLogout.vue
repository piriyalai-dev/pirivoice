<!-- eslint-disable vue/multi-word-component-names -- ชื่อตาม spec (หน้า logout SSO) -->
<script setup lang="ts">
import { onMounted } from 'vue';
import { useAuthStore } from '@/stores/auth';

const authStore = useAuthStore();

onMounted(() => {
  // 🔒 ล้าง session ฝั่ง PIRIvoice ด้วย (access_token + user_id_str + query cache)
  //    — มาจากปุ่ม "ออกจากระบบ" ของ Pixel เพื่อไม่ให้บัญชีคนเดิมแอบล็อกอินกลับอัตโนมัติ
  //       บนมือถือที่ยืมเพื่อนมาใช้ (เด้งกลับเข้า Pixel แล้ว SSO จะล็อกอินคนเดิมซ้ำ)
  authStore.logout();
  // ⚠️ location.replace (full load) — รีเซ็ต state ทั้งหมด + กัน guard/401 วน
  window.location.replace('/login');
});
</script>

<template>
  <div class="flex min-h-[60vh] flex-col items-center justify-center px-6 py-12 text-center">
    <i class="bi bi-box-arrow-right text-5xl text-stone-400"></i>
    <p class="mt-5 text-lg font-bold text-stone-900">กำลังออกจากระบบ…</p>
  </div>
</template>
