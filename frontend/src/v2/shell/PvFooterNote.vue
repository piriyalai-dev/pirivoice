<script setup lang="ts">
const isFixture = import.meta.env.VITE_UI_FIXTURE === '1'

withDefaults(
  defineProps<{
    variant?: 'faint' | 'work'
    roleLabel?: string
  }>(),
  {
    variant: 'faint',
    roleLabel: '',
  },
)
</script>

<template>
  <footer v-if="variant === 'work'">
    <template v-if="isFixture">
      ต้นแบบ · {{ roleLabel }}　<button type="button">เปลี่ยนบทบาท</button>　<button type="button">เริ่มใหม่</button>
    </template>
    <template v-else>PIRIvoice · พื้นที่ทำงานสภานักเรียนโรงเรียนพิริยาลัยจังหวัดแพร่</template>
  </footer>
  <div v-else class="faint">
    <template v-if="isFixture">
      PIRIvoice · ต้นแบบข้อมูลสมมติ<br /><button type="button">สลับบทบาท</button>　<button type="button">วิธีลองใช้</button>　<button type="button">เริ่มใหม่</button>
    </template>
    <template v-else>PIRIvoice · สภานักเรียนโรงเรียนพิริยาลัยจังหวัดแพร่</template>
  </div>
</template>
