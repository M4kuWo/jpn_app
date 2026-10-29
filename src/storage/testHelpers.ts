// Test-only helpers. 'fake-indexeddb/auto' installs an in-memory IndexedDB,
// so storage tests run in Node without a browser.
import 'fake-indexeddb/auto'
import type { Learner } from '../domain/types'
import { createDb } from './db'

let counter = 0

// A fresh, empty database for each test.
export const freshDb = () => createDb(`test-db-${Date.now()}-${counter++}`)

export const now = new Date('2026-10-29T09:00:00Z')
export const daysLater = (days: number) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000)

export const learner: Learner = {
  id: 'learner-1',
  goal: 'travel',
  level: 'beginner-1',
  dailyReviewTarget: 20,
  display: { script: 'kanjiFurigana', romaji: false },
}
