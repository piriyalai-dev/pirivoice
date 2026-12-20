<script setup lang="ts">
import PvPixelScene from '@/v2/icons/PvPixelScene.vue'
import PvButton from '@/v2/primitives/PvButton.vue'
import PvNote from '@/v2/primitives/PvNote.vue'
import PvSheet from '@/v2/primitives/PvSheet.vue'

const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ connect: [] }>()
</script>

<template>
  <PvSheet v-model="open" title="ระบบแปรอักษร">
    <div class="hero">
      <PvPixelScene canvas-id="campus2" />
      <small>ระบบแยกของโรงเรียน</small>
      <h2>Pixel Stand</h2>
      <p>ระบบแปรอักษรของโรงเรียน</p>
    </div>
    <PvNote>เข้าใช้ผ่านบัญชีโรงเรียนด้วย SSO ระบบ Pixel จะแสดงข้อมูลตามสิทธิ์ของคุณ</PvNote>
    <PvButton variant="primary" icon="out" wide @click="emit('connect')">
      ไปที่ Pixel ผ่าน SSO
    </PvButton>
    <small class="pixel-help sp">หากเชื่อมต่อไม่ได้ ให้ลองใหม่จากหน้าเข้าสู่ Pixel</small>
  </PvSheet>
</template>

<style scoped>
.pixel-help {
  display: grid;
  min-height: 44px;
  align-content: center;
  text-align: center;
}
</style>
