import type { Scheduler } from './scheduler'
import type { Grade, ReviewLog, ReviewState, Skill } from './types'

const stateKey = (learnerId: string, itemId: string, skill: Skill) =>
  `${learnerId}:${itemId}:${skill}`

// Returns the review rows that must be added so every (item, skill) pair has
// exactly one row. Saving a word from a lesson and later adding it to a deck
// both go through here, so the same word never ends up in two queues.
export const missingReviewStates = (
  existing: ReviewState[],
  learnerId: string,
  itemIds: string[],
  skills: Skill[],
  scheduler: Scheduler,
  now: Date,
): ReviewState[] => {
  const known = new Set(existing.map((s) => stateKey(s.learnerId, s.itemId, s.skill)))
  const added: ReviewState[] = []
  for (const itemId of itemIds) {
    for (const skill of skills) {
      const key = stateKey(learnerId, itemId, skill)
      if (known.has(key)) continue
      known.add(key)
      const { due, data } = scheduler.initial(now)
      added.push({
        learnerId,
        itemId,
        skill,
        due: due.toISOString(),
        schedulerId: scheduler.id,
        schedulerData: data,
      })
    }
  }
  return added
}

// The single review queue: everything due now, oldest first.
// A deck is just a filter (itemIds / skills) on this same queue.
export const getDueReviews = (
  states: ReviewState[],
  now: Date,
  filter?: { itemIds?: string[]; skills?: Skill[] },
): ReviewState[] => {
  const itemIds = filter?.itemIds && new Set(filter.itemIds)
  const skills = filter?.skills && new Set(filter.skills)
  return states
    .filter((s) => new Date(s.due).getTime() <= now.getTime())
    .filter((s) => !itemIds || itemIds.has(s.itemId))
    .filter((s) => !skills || skills.has(s.skill))
    .sort((a, b) => a.due.localeCompare(b.due))
}

// Records one answer: returns the updated row and the log entry to append.
export const applyReview = (
  state: ReviewState,
  grade: Grade,
  scheduler: Scheduler,
  now: Date,
): { state: ReviewState; log: ReviewLog } => {
  if (state.schedulerId !== scheduler.id) {
    throw new Error(
      `Review state was made by scheduler "${state.schedulerId}", not "${scheduler.id}"`,
    )
  }
  const { due, data } = scheduler.next(state.schedulerData, grade, now)
  return {
    state: { ...state, due: due.toISOString(), schedulerData: data },
    log: {
      learnerId: state.learnerId,
      itemId: state.itemId,
      skill: state.skill,
      reviewedAt: now.toISOString(),
      grade,
    },
  }
}
