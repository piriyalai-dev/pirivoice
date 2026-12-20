import { reactive, ref } from 'vue'
import {
  createBookmark,
  deleteBookmark,
  getBookmarkStatus,
  listBookmarks,
} from '@/services/bookmark'

export function useBoardBookmarks() {
  const ids = reactive(new Map<number, number>())
  const pending = reactive(new Set<number>())
  const loading = ref(false)
  const uncertain = ref(true)
  const known = new Set<number>()
  let request = 0

  async function load(boardId?: number) {
    const seq = ++request
    ids.clear()
    known.clear()
    uncertain.value = true
    loading.value = true
    try {
      if (boardId !== undefined) {
        const status = await getBookmarkStatus('board', boardId)
        if (seq !== request) return
        if (status.bookmark_id !== null) ids.set(boardId, status.bookmark_id)
        known.add(boardId)
      } else {
        const result = await listBookmarks({ entity_type: 'board', limit: 100 })
        if (seq !== request) return
        for (const item of result.items) ids.set(item.entity_id, item.id)
        uncertain.value = result.total > result.items.length
      }
    } catch {
      // Resolve unknown status on explicit user interaction if the initial read failed.
    } finally {
      if (seq === request) loading.value = false
    }
  }

  async function toggle(boardId: number) {
    if (loading.value || pending.has(boardId)) return
    const seq = request
    pending.add(boardId)
    try {
      let saved = ids.get(boardId)
      if (saved === undefined && uncertain.value && !known.has(boardId)) {
        saved = (await getBookmarkStatus('board', boardId)).bookmark_id ?? undefined
        if (seq !== request) return
      }
      if (saved !== undefined) {
        await deleteBookmark(saved)
        if (seq !== request) return
        ids.delete(boardId)
      } else {
        const created = await createBookmark('board', boardId)
        if (seq !== request) return
        ids.set(boardId, created.id)
      }
      known.add(boardId)
      return ids.has(boardId)
    } finally {
      pending.delete(boardId)
    }
  }

  return { ids, pending, loading, load, toggle }
}
