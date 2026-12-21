<script setup lang="ts">
import { SCHOOL_SYSTEMS, EXTERNAL_NOTICE } from '@/constants/schoolSystems'
import PvIcon from '@/v2/icons/PvIcon.vue'

const emit = defineEmits<{
  openPixel: []
}>()
</script>

<template>
  <div class="tools">
    <h3>ระบบโรงเรียน</h3>
    <button type="button" class="row" @click="emit('openPixel')">
      <PvIcon name="grid" />แปรอักษร (Pixel)
    </button>
    <template v-for="system in SCHOOL_SYSTEMS" :key="system.key">
      <a v-if="system.kind === 'external'" :href="system.url" :title="EXTERNAL_NOTICE">
        <PvIcon :name="system.key === 'ess' ? 'book' : 'school'" />
        {{ system.key === 'ess' ? 'ระบบ ESS' : system.label }}<PvIcon name="out" icon-class="ext" />
      </a>
    </template>
  </div>
</template>
