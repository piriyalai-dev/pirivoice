import {
  MAIN_CATEGORIES,
  type Category,
  type IssueLevel,
  type MainCategory,
  type RequestedDestination,
} from '@/types/issue'

export const DESTINATIONS = [
  { value: 'normal', label: 'แจ้งตามสายงาน' },
  { value: 'talk', label: 'ขอเปิดพูดคุย' },
  { value: 'vote', label: 'ขอเปิดโหวต' },
] as const

export const ISSUE_TITLE_LIMIT = 200
export const ISSUE_DESCRIPTION_LIMIT = 5000

export interface IssueDraft {
  main: MainCategory | ''
  category: Category | ''
  title: string
  description: string
  anonymous: boolean
  destination: RequestedDestination
  startLevel: IssueLevel
}

export function parseDestination(value: unknown): RequestedDestination | undefined {
  return DESTINATIONS.find((item) => item.value === value)?.value
}

export function emptyIssueDraft(destination: RequestedDestination = 'normal'): IssueDraft {
  return {
    main: '',
    category: '',
    title: '',
    description: '',
    anonymous: false,
    destination,
    startLevel: 'room',
  }
}

export function isSubcategory(main: MainCategory | '', value: unknown): value is Category {
  return Boolean(
    main &&
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(MAIN_CATEGORIES[main].subcategories, value),
  )
}

export function readIssueDraft(key: string, entry: RequestedDestination): IssueDraft | null {
  try {
    const record: unknown = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (!record || typeof record !== 'object' || !('v' in record) || record.v !== 1) return null
    const data = record as Partial<IssueDraft> & { entry?: unknown }
    const main =
      typeof data.main === 'string' &&
      Object.prototype.hasOwnProperty.call(MAIN_CATEGORIES, data.main)
        ? data.main
        : ''
    return {
      main,
      category: isSubcategory(main, data.category) ? data.category : '',
      title: typeof data.title === 'string' ? data.title.slice(0, ISSUE_TITLE_LIMIT) : '',
      description:
        typeof data.description === 'string'
          ? data.description.slice(0, ISSUE_DESCRIPTION_LIMIT)
          : '',
      anonymous: data.anonymous === true,
      destination: data.entry === entry ? (parseDestination(data.destination) ?? entry) : entry,
      startLevel:
        data.startLevel === 'level' || data.startLevel === 'council' ? data.startLevel : 'room',
    }
  } catch {
    return null
  }
}
