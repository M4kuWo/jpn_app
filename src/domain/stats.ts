// Learning statistics from the review queue and the answer log. Works with
// any scheduler: intervals are measured as "next due − last answer".
//
// The brief: streaks and session counts are diagnostics, not learning
// outcomes, so these stats show recall and spacing, not streaks.

import type { ReviewLog, ReviewState, Skill } from './types'

const dayMs = 86_400_000

// Mature = next review at least 21 days after the last answer (Anki's
// definition, so numbers mean the same as there).
export const matureDays = 21

// Local calendar day, so "today" matches the learner's clock.
export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

export type Filter = { itemIds?: string[]; skills?: Skill[] }

const matches = (x: { itemId: string; skill: Skill }, f: Filter | undefined) =>
  (!f?.itemIds || f.itemIds.includes(x.itemId)) && (!f?.skills || f.skills.includes(x.skill))

export type Stats = {
  cards: { new: number; learning: number; mature: number }
  dueNow: number
  reviewedToday: number
  recall30: { right: number; total: number } | null // answers on cards seen before, last 30 days
  heatmap: { day: string; count: number }[] // oldest first, `weeks` × 7 days ending today
  forecast: { day: string; count: number }[] // today (incl. overdue) and the next 6 days
}

export const computeStats = (
  states: ReviewState[],
  logs: ReviewLog[],
  now: Date,
  filter?: Filter,
  weeks = 12,
): Stats => {
  const s = states.filter((x) => matches(x, filter))
  const l = logs.filter((x) => matches(x, filter)).sort((a, b) => a.reviewedAt.localeCompare(b.reviewedAt))
  const lastAnswer = new Map<string, string>()
  for (const log of l) lastAnswer.set(`${log.itemId}:${log.skill}`, log.reviewedAt)

  const cards = { new: 0, learning: 0, mature: 0 }
  for (const state of s) {
    const last = lastAnswer.get(`${state.itemId}:${state.skill}`)
    if (!last) cards.new++
    else if ((new Date(state.due).getTime() - new Date(last).getTime()) / dayMs >= matureDays) cards.mature++
    else cards.learning++
  }

  const today = dayKey(now)
  const perDay = new Map<string, number>()
  for (const log of l) {
    const k = dayKey(new Date(log.reviewedAt))
    perDay.set(k, (perDay.get(k) ?? 0) + 1)
  }

  // Recall: answers to cards that had been answered before (first sight
  // isn't recall), in the last 30 days.
  const since = now.getTime() - 30 * dayMs
  const seen = new Set<string>()
  let right = 0
  let total = 0
  for (const log of l) {
    const key = `${log.itemId}:${log.skill}`
    if (seen.has(key) && new Date(log.reviewedAt).getTime() >= since) {
      total++
      if (log.grade !== 'again') right++
    }
    seen.add(key)
  }

  const first = addDays(startOfDay(now), -(weeks * 7 - 1))
  const heatmap = Array.from({ length: weeks * 7 }, (_, i) => {
    const day = dayKey(addDays(first, i))
    return { day, count: perDay.get(day) ?? 0 }
  })

  const forecast = Array.from({ length: 7 }, (_, i) => {
    const end = addDays(startOfDay(now), i + 1).getTime()
    const start = i === 0 ? -Infinity : addDays(startOfDay(now), i).getTime()
    return {
      day: dayKey(addDays(now, i)),
      count: s.filter((x) => {
        const t = new Date(x.due).getTime()
        return t >= start && t < end
      }).length,
    }
  })

  return {
    cards,
    dueNow: s.filter((x) => new Date(x.due).getTime() <= now.getTime()).length,
    reviewedToday: perDay.get(today) ?? 0,
    recall30: total > 0 ? { right, total } : null,
    heatmap,
    forecast,
  }
}
