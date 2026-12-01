<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { ImportPreview, ImportPreviewAction, ImportPreviewRow } from '@/types/student';
import {
  PREVIEW_ACTION_LABELS,
  PREVIEW_ACTION_BADGE,
  PREVIEW_ACTION_ORDER,
  isSelectableAction,
} from '@/constants/importPreview';
import AppCard from '@/components/ui/AppCard.vue';
import AppButton from '@/components/ui/AppButton.vue';
import AppChip from '@/components/ui/AppChip.vue';

/**
 * 🔍 Dry Run — แผงตรวจผลก่อนนำเข้า
 * - แสดงว่าไฟล์จะเพิ่ม/แก้/ย้าย/ไม่เปลี่ยน/ผิดแถวไหน (backend คำนวณมาแล้ว)
 * - เลือกได้ 2 ชั้น: chip ตามประเภท (toggle ทั้งกลุ่ม) + checkbox รายแถว
 * - จำกัด 50 แถว/หน้า (ไฟล์สูงสุด 5,000 แถว — ห้าม render checkbox ทั้งหมดพร้อมกันบนมือถือ)
 * - ⚠️ ไม่ใช้ `AppSheet` (มีกฎห้ามใส่ตัวเลือก/ฟอร์มในชีต) — ใช้การ์ด inline แทน
 */
const props = withDefaults(
  defineProps<{
    preview: ImportPreview;
    /** กำลังส่ง start-import-job */
    isStarting?: boolean;
  }>(),
  { isStarting: false },
);

const emit = defineEmits<{
  confirm: [rows: number[]];
  close: [];
}>();

const PAGE_SIZE = 50;
const page = ref(1);
const selected = ref<Set<number>>(new Set());

function defaultSelection(preview: ImportPreview): Set<number> {
  const selectable = new Set(
    preview.rows.filter((r) => isSelectableAction(r.action)).map((r) => r.row_no),
  );
  // งานที่เคยเลือกไว้ (FAILED → ลองใหม่) — เก็บเฉพาะแถวที่ยังเลือกได้
  if (preview.selected_rows && preview.selected_rows.length) {
    return new Set(preview.selected_rows.filter((n) => selectable.has(n)));
  }
  return selectable;
}

watch(
  () => props.preview,
  (preview) => {
    selected.value = defaultSelection(preview);
    page.value = 1;
  },
  { immediate: true },
);

const selectableRows = computed(() =>
  props.preview.rows.filter((r) => isSelectableAction(r.action)),
);
const selectedCount = computed(() => selected.value.size);
const pageCount = computed(() =>
  Math.max(1, Math.ceil(props.preview.rows.length / PAGE_SIZE)),
);
const pageRows = computed(() => {
  const start = (page.value - 1) * PAGE_SIZE;
  return props.preview.rows.slice(start, start + PAGE_SIZE);
});

const actionCounts = computed<Record<ImportPreviewAction, number>>(() => {
  const counts: Record<ImportPreviewAction, number> = {
    create: 0,
    update: 0,
    move: 0,
    reactivate: 0,
    unchanged: 0,
    error: 0,
  };
  for (const row of props.preview.rows) counts[row.action] += 1;
  return counts;
});

function actionTotal(action: ImportPreviewAction): number {
  return actionCounts.value[action];
}

function actionAllSelected(action: ImportPreviewAction): boolean {
  const rows = props.preview.rows.filter(
    (r) => r.action === action && isSelectableAction(r.action),
  );
  return rows.length > 0 && rows.every((r) => selected.value.has(r.row_no));
}

function toggleAction(action: ImportPreviewAction): void {
  if (!isSelectableAction(action)) return;
  const rows = props.preview.rows.filter(
    (r) => r.action === action && isSelectableAction(r.action),
  );
  const allSelected = rows.every((r) => selected.value.has(r.row_no));
  const next = new Set(selected.value);
  for (const row of rows) {
    if (allSelected) next.delete(row.row_no);
    else next.add(row.row_no);
  }
  selected.value = next;
}

function toggleRow(row: ImportPreviewRow): void {
  if (!isSelectableAction(row.action)) return;
  const next = new Set(selected.value);
  if (next.has(row.row_no)) next.delete(row.row_no);
  else next.add(row.row_no);
  selected.value = next;
}

function selectAll(): void {
  selected.value = new Set(selectableRows.value.map((r) => r.row_no));
}

function clearAll(): void {
  selected.value = new Set();
}

function confirm(): void {
  if (props.isStarting || selectedCount.value === 0) return;
  emit('confirm', [...selected.value].sort((a, b) => a - b));
}

function roomText(row: ImportPreviewRow): string {
  if (row.action === 'move') {
    return `${row.old_room_code ?? '—'} → ${row.new_room_code ?? '—'}`;
  }
  return row.new_room_code ?? row.old_room_code ?? '—';
}

function roleText(row: ImportPreviewRow): string {
  const roleChanged = row.changed_fields.includes('ตำแหน่ง');
  if (row.action === 'move' || roleChanged) {
    return `${row.old_role_label ?? '—'} → ${row.new_role_label ?? '—'}`;
  }
  return row.new_role_label ?? '—';
}

function prevPage(): void {
  if (page.value > 1) page.value -= 1;
}

function nextPage(): void {
  if (page.value < pageCount.value) page.value += 1;
}
</script>

<template>
  <AppCard class="mt-5 border-brand/20">
    <div class="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="text-lg font-bold text-stone-900">
          <i class="bi bi-clipboard-check mr-1 text-brand"></i>
          ตรวจผลก่อนนำเข้า (Dry Run)
        </h2>
        <p class="mt-1 text-xs text-ink-3">
          ยังไม่มีข้อมูลถูกเขียนลงระบบ — เลือกได้ว่าจะนำเข้าแถวไหน แล้วกด “ยืนยันนำเข้า”
        </p>
      </div>
      <button
        type="button"
        class="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-500 transition hover:bg-stone-50 hover:text-stone-800"
        title="ปิดแผงตรวจผล"
        aria-label="ปิดแผงตรวจผล"
        @click="emit('close')"
      >
        <i class="bi bi-x-lg"></i>
      </button>
    </div>

    <!-- คำเตือนระดับงาน (เช่น ไม่ได้ระบุปีการศึกษา) -->
    <div
      v-if="preview.warnings.length"
      class="mb-3 space-y-1 rounded-xl border border-brand/20 bg-brand/5 px-3 py-2.5 text-sm text-stone-700"
      role="alert"
    >
      <p v-for="(warning, idx) in preview.warnings" :key="idx" class="flex gap-1.5">
        <i class="bi bi-exclamation-triangle mt-0.5 shrink-0 text-brand"></i>
        <span>{{ warning }}</span>
      </p>
    </div>

    <!-- chip ตามประเภท: คลิก = เลือก/ไม่เลือกทั้งกลุ่ม (unchanged/error เลือกไม่ได้) -->
    <div
      class="mb-3 flex flex-wrap items-center gap-2"
      role="group"
      aria-label="เลือกตามประเภทการเปลี่ยนแปลง"
    >
      <span
        class="inline-flex h-11 items-center rounded-full bg-stone-100 px-3.5 text-[13px] font-semibold text-stone-600"
      >
        ทั้งหมด {{ preview.summary.total }}
      </span>
      <AppChip
        v-for="action in PREVIEW_ACTION_ORDER"
        :key="action"
        :label="`${PREVIEW_ACTION_LABELS[action]} ${actionTotal(action)}`"
        :active="isSelectableAction(action) && actionAllSelected(action)"
        :disabled="!isSelectableAction(action) || actionTotal(action) === 0"
        @click="toggleAction(action)"
      />
    </div>

    <!-- toolbar เลือกทั้งหมด / ล้าง -->
    <div class="mb-3 flex flex-wrap items-center gap-2 text-xs">
      <button
        type="button"
        class="inline-flex h-11 items-center rounded-lg border border-stone-200 bg-white px-3 font-medium text-stone-600 transition hover:bg-stone-50 hover:text-stone-800"
        @click="selectAll"
      >
        <i class="bi bi-check2-square mr-1"></i> เลือกทั้งหมด
      </button>
      <button
        type="button"
        class="inline-flex h-11 items-center rounded-lg border border-stone-200 bg-white px-3 font-medium text-stone-600 transition hover:bg-stone-50 hover:text-stone-800"
        @click="clearAll"
      >
        <i class="bi bi-x-square mr-1"></i> ล้างการเลือก
      </button>
      <span class="text-ink-3">
        เลือกแล้ว
        <b class="text-stone-800">{{ selectedCount }}</b> /
        {{ selectableRows.length }} แถวที่นำเข้าได้
      </span>
    </div>

    <!-- ตารางรายแถว (แบ่งหน้า) -->
    <div class="overflow-x-auto rounded-xl border border-stone-200">
      <table class="w-full min-w-[760px] text-sm">
        <thead>
          <tr class="bg-stone-50 text-left text-[11px] text-stone-500">
            <th class="w-12 px-3 py-3 font-semibold">เลือก</th>
            <th class="px-3 py-3 font-semibold">แถว</th>
            <th class="px-3 py-3 font-semibold">นักเรียน</th>
            <th class="px-3 py-3 font-semibold">ห้อง</th>
            <th class="px-3 py-3 font-semibold">ตำแหน่ง</th>
            <th class="min-w-[220px] px-3 py-3 font-semibold">ผล / รายละเอียด</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-stone-100 bg-white">
          <tr
            v-for="row in pageRows"
            :key="row.row_no"
            class="align-top"
            :class="!isSelectableAction(row.action) ? 'opacity-60' : ''"
          >
            <td class="px-3 py-2.5">
              <input
                type="checkbox"
                class="h-5 w-5 accent-brand"
                :checked="selected.has(row.row_no)"
                :disabled="!isSelectableAction(row.action)"
                :aria-label="`เลือกแถว ${row.row_no}`"
                @change="toggleRow(row)"
              />
            </td>
            <td class="px-3 py-2.5 font-mono text-xs text-ink-3">{{ row.row_no }}</td>
            <td class="px-3 py-2.5">
              <div class="font-medium text-stone-800">{{ row.full_name || '—' }}</div>
              <div class="text-xs text-ink-3">
                {{ row.student_id || '—' }}
                <span v-if="row.student_no !== null"> · เลขที่ {{ row.student_no }}</span>
              </div>
            </td>
            <td class="px-3 py-2.5 text-stone-700">
              {{ roomText(row) }}
              <div v-if="row.room_will_be_created" class="text-[11px] text-ink-3">สร้างห้องใหม่</div>
            </td>
            <td class="px-3 py-2.5 text-stone-700">{{ roleText(row) }}</td>
            <td class="px-3 py-2.5">
              <span
                class="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                :class="PREVIEW_ACTION_BADGE[row.action]"
              >
                {{ PREVIEW_ACTION_LABELS[row.action] }}
              </span>
              <div v-if="row.changed_fields.length" class="mt-1 text-[11px] text-stone-600">
                {{ row.changed_fields.join(' · ') }}
              </div>
              <div
                v-for="(warning, idx) in row.warnings"
                :key="idx"
                class="mt-1 text-[11px] text-brand"
              >
                <i class="bi bi-exclamation-circle mr-0.5"></i>{{ warning }}
              </div>
              <div v-if="row.error" class="mt-1 text-[11px] text-brand">{{ row.error }}</div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- แบ่งหน้า -->
    <div v-if="pageCount > 1" class="mt-3 flex items-center justify-between gap-2">
      <AppButton variant="secondary" size="sm" :disabled="page <= 1" @click="prevPage">
        ก่อนหน้า
      </AppButton>
      <span class="text-xs text-ink-3">หน้า {{ page }} / {{ pageCount }}</span>
      <AppButton
        variant="secondary"
        size="sm"
        :disabled="page >= pageCount"
        @click="nextPage"
      >
        ถัดไป
      </AppButton>
    </div>

    <!-- แถบยืนยัน (sticky ล่างจอบนมือถือ) -->
    <div
      class="sticky bottom-0 -mx-5 mt-4 flex flex-wrap items-center gap-3 border-t border-stone-200 bg-white/95 px-5 py-3 backdrop-blur sm:-mx-6 sm:px-6"
    >
      <span class="text-sm text-stone-600">
        เลือกแล้ว <b class="text-stone-900">{{ selectedCount }}</b> แถว
      </span>
      <AppButton
        class="ml-auto"
        :loading="isStarting"
        :disabled="selectedCount === 0"
        @click="confirm"
      >
        <template #icon><i class="bi bi-check2-circle" aria-hidden="true" /></template>
        ยืนยันนำเข้า ({{ selectedCount }})
      </AppButton>
    </div>
  </AppCard>
</template>
