<script setup lang="ts">
import PvSheet from '@/v2/primitives/PvSheet.vue'
import PvLinkRow from '@/v2/primitives/PvLinkRow.vue'

defineProps<{
  modelValue: boolean
  canManageAnnouncements: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [open: boolean]
  selectAction: [action: 'post' | 'issue-normal' | 'issue-talk' | 'issue-vote' | 'announcement']
}>()

function pick(action: 'post' | 'issue-normal' | 'issue-talk' | 'issue-vote' | 'announcement') {
  emit('update:modelValue', false)
  emit('selectAction', action)
}
</script>

<template>
  <PvSheet
    :model-value="modelValue"
    title="สร้าง"
    heading-id="dt"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <PvLinkRow
      icon="photo"
      title="เขียนโพสต์"
      subtitle="ข้อความ รูปภาพ หรือไอเดีย · เผยแพร่ทันที"
      @click="pick('post')"
    />
    <PvLinkRow
      icon="lock"
      title="แจ้งเรื่อง"
      subtitle="ส่งให้ผู้รับผิดชอบตามสายงาน · ไม่ขึ้นฟีด"
      @click="pick('issue-normal')"
    />
    <PvLinkRow
      icon="chat"
      title="ขอเปิดพูดคุย"
      subtitle="ให้สภาพิจารณาเปิดกระทู้สาธารณะ"
      @click="pick('issue-talk')"
    />
    <PvLinkRow
      icon="vote"
      title="ขอเปิดโหวต"
      subtitle="ส่งคำขอให้สภาพิจารณาตัวเลือก"
      @click="pick('issue-vote')"
    />
    <PvLinkRow
      v-if="canManageAnnouncements"
      icon="meg"
      title="ประกาศโรงเรียน"
      subtitle="เผยแพร่ในนามหน่วยงาน"
      @click="pick('announcement')"
    />
  </PvSheet>
</template>
