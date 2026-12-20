<script setup lang="ts">
import PvIcon from '@/v2/icons/PvIcon.vue'
import PvTitleBar from '@/v2/primitives/PvTitleBar.vue'
import PvFooterNote from '@/v2/shell/PvFooterNote.vue'
</script>

<template>
  <PvTitleBar title="ภาพรวม">
    <button type="button" class="primary"><PvIcon name="job" />ดูคิวงาน</button>
  </PvTitleBar>
  <p class="muted">ภาพรวมโรงเรียน · ข้อมูลรวม ไม่แสดงเนื้อหาส่วนตัว · ภาคเรียน 2/2569</p>
  <div class="metricrow">
    <div class="metric">
      <small>เรื่องทั้งหมด</small>
      <strong>9</strong>
      <span class="badge"><PvIcon name="job" /></span>
    </div>
    <div class="metric">
      <small>รอรับเรื่อง</small>
      <strong>4</strong>
      <span class="badge sand"><PvIcon name="time" /></span>
    </div>
    <div class="metric">
      <small>กำลังดำเนินการ</small>
      <strong>3</strong>
      <span class="badge"><PvIcon name="edit" /></span>
    </div>
    <div class="metric">
      <small>แก้ไขแล้ว</small>
      <strong>1</strong>
      <span class="badge mint"><PvIcon name="tick" /></span>
    </div>
  </div>
  <PvFooterNote variant="work" role-label="ประธานสภา" />
</template>
