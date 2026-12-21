import type { PublicAnnouncement } from '@/types/announcement'
import type { BoardSummary } from '@/types/board'
import type { HomeSummary } from '@/types/home'

export function announcementLink(
  link: PublicAnnouncement['link'],
  origin = window.location.origin,
) {
  if (!link) return null
  try {
    const url = new URL(link, origin)
    if (!['http:', 'https:'].includes(url.protocol)) return null
    const route = /^\/app\/(events|boards)\/(\d+)\/?$/.exec(url.pathname)
    if (url.origin === origin && route) {
      return {
        kind: 'internal' as const,
        entity: route[1],
        id: Number(route[2]),
        href: url.pathname + url.search + url.hash,
      }
    }
    return { kind: 'external' as const, href: url.href }
  } catch {
    return null
  }
}

export function uniqueById<T extends { id: number }>(items: readonly T[]): T[] {
  return [...new Map(items.map((item) => [item.id, item])).values()]
}

export function buildTodayFeed(summary: HomeSummary, boards: readonly BoardSummary[]) {
  const announcements = uniqueById(summary.announcements)
  const urgent = announcements.find((a) => a.priority === 'urgent')
  const events = uniqueById(summary.closing_soon_events)
  const polls = uniqueById(summary.unvoted_boards)
  const event = events.find((e) => !e.my_registration_status)
  const poll = polls[0]
  const normal = announcements[0]
  const highlight = urgent
    ? { kind: 'announcement' as const, item: urgent }
    : event
      ? { kind: 'event' as const, item: event }
      : poll
        ? { kind: 'poll' as const, item: poll }
        : normal
          ? { kind: 'announcement' as const, item: normal }
          : null

  const link = highlight?.kind === 'announcement' ? announcementLink(highlight.item.link) : null
  const linkedEventId = link?.kind === 'internal' && link.entity === 'events' ? link.id : null
  const linkedBoardId = link?.kind === 'internal' && link.entity === 'boards' ? link.id : null
  const boardList = uniqueById(boards)
  const visibleBoards = boardList.filter(
    (b) => !(highlight?.kind === 'poll' && highlight.item.id === b.id) && b.id !== linkedBoardId,
  )
  const listedBoardIds = new Set(boardList.map((b) => b.id))
  return {
    highlight,
    announcements,
    boardList,
    visibleBoards,
    events: events.filter(
      (e) => e.id !== linkedEventId && !(highlight?.kind === 'event' && highlight.item.id === e.id),
    ),
    plans: events.filter(
      (e) =>
        ['registered', 'checked_in'].includes(e.my_registration_status ?? '') &&
        e.id !== linkedEventId,
    ),
    extraPolls: polls.filter(
      (b) =>
        !listedBoardIds.has(b.id) &&
        b.id !== linkedBoardId &&
        !(highlight?.kind === 'poll' && highlight.item.id === b.id),
    ),
  }
}
