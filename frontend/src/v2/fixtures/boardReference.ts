import type { BoardComment, BoardDetail, BoardType } from '@/types/board'
import { FIXTURE_FEED_POSTS, FIXTURE_MEDIA_FILES, type FixtureFeedPost } from './referenceAdapter'

const date = '2026-12-21T07:00:00+07:00'

export function fixtureBoard(post: FixtureFeedPost): BoardDetail {
  const type: BoardType = post.poll ? 'vote' : post.id === 2 ? 'suggestion' : 'talk'
  return {
    id: post.id,
    board_type: type,
    title: post.title,
    description: post.body,
    cover_image_url: null,
    source_issue_id: null,
    author_id: 10 + post.id,
    author_name: post.name,
    is_anonymous: false,
    view_count: 0,
    comment_count: post.commentCount,
    reaction_count: post.likes,
    status: 'active',
    tags: [],
    total_votes: post.poll?.counts.reduce((a, b) => a + b, 0) ?? 0,
    created_at: date,
    allow_comments: !post.closedComments,
    cover_editable: false,
    my_vote_choice_id: null,
    choices:
      post.poll?.choices.map((choice_text, index) => ({
        id: index + 1,
        choice_text,
        description: null,
        image_url: null,
        sort_order: index,
        vote_count: post.poll?.counts[index] ?? 0,
      })) ?? [],
    comments: post.id === 0 ? fixtureComments() : [],
  }
}

function comment(
  id: number,
  commenter_name: string,
  body: string,
  parent_comment_id: number | null,
): BoardComment {
  return {
    id,
    commenter_name,
    body,
    parent_comment_id,
    user_id: 20 + id,
    created_at: date,
    updated_at: null,
    is_edited: false,
    replies: [],
  }
}

// Keep all fixture initialization behind the compile-time fixture branches used by the views.
function fixtureComments() {
  return [
    comment(1, 'นนท์', 'ไปด้วยคนครับ มีลูกบาสไปให้ด้วย', null),
    comment(2, 'ข้าวหอม', 'เราไปได้ตอน 12.15 ยังทันมั้ย', null),
    comment(3, 'มิ้นท์', 'ทัน ๆ เจอกันที่สนามเลย', null),
  ]
}

export function getFixtureCommentImage() {
  return FIXTURE_MEDIA_FILES[2]
}

export function getFixtureBoardPosts() {
  return FIXTURE_FEED_POSTS.filter((post) => post.id === 0 || post.id === 2)
}
