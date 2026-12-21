<script setup lang="ts">
import { computed } from 'vue'
import { qrSvgDataUrl } from '@/qr'

const props = withDefaults(
  defineProps<{
    value: string
    size?: number
    alt?: string
  }>(),
  { size: 220, alt: 'คิวอาร์โค้ดเช็กอินกิจกรรม' },
)

const src = computed<string | null>(() => {
  try {
    return qrSvgDataUrl(props.value)
  } catch {
    return null
  }
})
</script>

<template>
  <div class="pv-qr-wrap">
    <img
      v-if="src"
      :src="src"
      :alt="alt"
      :width="size"
      :height="size"
      class="pv-qr-img"
      data-testid="qr-code"
    />
    <p v-else class="note" role="alert">แสดงคิวอาร์ไม่ได้ — ใช้รหัสเช็กอินด้านล่างแทน</p>
  </div>
</template>

<style scoped>
.pv-qr-wrap {
  display: flex;
  justify-content: center;
  margin: 12px 0;
}

.pv-qr-img {
  border: 1px solid var(--pv-line);
  border-radius: 12px;
  background: #fff;
}
</style>
