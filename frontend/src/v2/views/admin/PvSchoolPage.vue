<script setup lang="ts">
import { computed, defineAsyncComponent, type Component } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { canOpenSchoolPage } from './schoolOperations'
import PvEmpty from '@/v2/primitives/PvEmpty.vue'
const route = useRoute()
const auth = useAuthStore()
const views: Record<string, Component> = {
  'academic-years': defineAsyncComponent(() => import('./PvAcademicYearsView.vue')),
  'academic-year-new': defineAsyncComponent(() => import('./PvAcademicYearFormView.vue')),
  'academic-year-edit': defineAsyncComponent(() => import('./PvAcademicYearFormView.vue')),
  'academic-terms': defineAsyncComponent(() => import('./PvAcademicTermsView.vue')),
  'student-moves': defineAsyncComponent(() => import('./PvMovesView.vue')),
  'import-students': defineAsyncComponent(() => import('./PvImportView.vue')),
  'promote-students': defineAsyncComponent(() => import('./PvPromoteView.vue')),
  'year-reconciliation': defineAsyncComponent(() => import('./PvReconcileView.vue')),
  'orphaned-assignments': defineAsyncComponent(() => import('./PvHandoffView.vue')),
  'audit-logs': defineAsyncComponent(() => import('./PvAuditView.vue')),
  'server-status': defineAsyncComponent(() => import('./PvSystemView.vue')),
}
const view = computed(() =>
  canOpenSchoolPage(String(route.name), auth) ? views[String(route.name)] : null,
)
</script>
<template>
  <component
    :is="view"
    v-if="view"
    :key="[route.name, route.params.id, auth.user?.id].join('-')"
  /><PvEmpty v-else message="ไม่มีสิทธิ์เข้าถึงหน้านี้" />
</template>
<style>
html[data-ui='v2'] .work .paper input[type='checkbox'] {
  width: 20px;
  height: 20px;
  min-height: 20px;
  flex-shrink: 0;
}
html[data-ui='v2'] .work .paper fieldset {
  min-width: 0;
}
</style>
