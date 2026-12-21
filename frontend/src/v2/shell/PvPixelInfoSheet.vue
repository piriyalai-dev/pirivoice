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
    <PvNote>เข้าใช้งานได้เลยด้วยบัญชีโรงเรียนของคุณ ไม่ต้องกรอกรหัสผ่านใหม่</PvNote>
    <PvButton variant="primary" icon="out" wide @click="emit('connect')">
      เข้าสู่ระบบพิกเซล
    </PvButton>
    <small class="pixel-help sp">หากเข้าไม่ได้ ให้ลองกดใหม่อีกครั้ง</small>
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
