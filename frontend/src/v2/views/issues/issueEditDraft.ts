import {
  MAIN_CATEGORIES,
  type Category,
  type Issue,
  type MainCategory,
  type UpdateIssuePayload,
} from '@/types/issue'

export interface IssueEditValues {
  main: MainCategory
  category: Category
  title: string
  description: string
  anonymous: boolean
}

export function valuesFromIssue(issue: Issue): IssueEditValues {
  return {
    main: issue.main_category,
    category: issue.category,
    title: issue.title,
    description: issue.description,
    anonymous: issue.is_anonymous,
  }
}

function normalized(values: IssueEditValues): IssueEditValues {
  return { ...values, title: values.title.trim(), description: values.description.trim() }
}

export function buildIssuePatch(
  baseline: IssueEditValues,
  current: IssueEditValues,
): UpdateIssuePayload {
  const before = normalized(baseline)
  const after = normalized(current)
  const patch: UpdateIssuePayload = {}
  if (after.main !== before.main || after.category !== before.category) {
    patch.main_category = after.main
    patch.category = after.category
  }
  if (after.title !== before.title) patch.title = after.title
  if (after.description !== before.description) patch.description = after.description
  if (after.anonymous !== before.anonymous) patch.is_anonymous = after.anonymous
  return patch
}

export function isEditDirty(baseline: IssueEditValues, current: IssueEditValues): boolean {
  return Object.keys(buildIssuePatch(baseline, current)).length > 0
}

export function editDraftKey(issueId: number, userId: number): string {
  return `piri_v2_issue_edit_${issueId}_${userId}`
}

function validCategory(main: MainCategory, category: unknown): category is Category {
  return (
    typeof category === 'string' &&
    Object.prototype.hasOwnProperty.call(MAIN_CATEGORIES[main].subcategories, category)
  )
}

export function readEditDraft(key: string, issueId: number): IssueEditValues | null {
  try {
    const record: unknown = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (!record || typeof record !== 'object' || !('v' in record) || record.v !== 1) return null
    const data = record as Record<string, unknown>
    if (data.issueId !== issueId) return null
    if (typeof data.main !== 'string' || !Object.prototype.hasOwnProperty.call(MAIN_CATEGORIES, data.main)) {
      return null
    }
    const main = data.main as MainCategory
    if (!validCategory(main, data.category) || typeof data.title !== 'string' || typeof data.description !== 'string') {
      return null
    }
    return {
      main,
      category: data.category,
      title: data.title,
      description: data.description,
      anonymous: data.anonymous === true,
    }
  } catch {
    return null
  }
}

export function writeEditDraft(key: string, issueId: number, values: IssueEditValues): void {
  try {
    sessionStorage.setItem(key, JSON.stringify({ v: 1, issueId, ...values }))
  } catch {
    /* storage unavailable */
  }
}

export function clearEditDraft(key: string): void {
  try {
    sessionStorage.removeItem(key)
  } catch {
    /* storage unavailable */
  }
}
