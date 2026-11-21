import { describe, expect, it } from 'vitest'
import { ladderScheduler } from '../domain/scheduler'
import { freshDb, learner, now } from './testHelpers'
import {
  contextsForItem,
  deleteText,
  knownItemIds,
  listTexts,
  markKnown,
  saveText,
  saveWordWithSentence,
  titleFor,
  unmarkKnown,
} from './readingStore'

const context = (id: string, sentence: string, textId?: string) => ({
  id,
  learnerId: learner.id,
  itemId: 'jmdict-1',
  sentence,
  highlight: { start: 0, end: 2 },
  textId,
  addedAt: now.toISOString(),
})

describe('reading store', () => {
  it('saves a word once, with each sentence attached once', async () => {
    const db = freshDb()
    expect(await saveWordWithSentence(db, context('c1', '雨が降る。', 't1'), ladderScheduler, now)).toBe(true)
    expect(await saveWordWithSentence(db, context('c2', '雨が降る。', 't1'), ladderScheduler, now)).toBe(false)
    expect(await saveWordWithSentence(db, context('c3', '雨の日。'), ladderScheduler, now)).toBe(true)

    // One item, one set of review cards: no second queue for the same word.
    expect(await db.savedItems.count()).toBe(1)
    expect((await db.savedItems.toArray())[0]!.sourceContext).toEqual({ type: 'reading', refId: 't1' })
    expect(await db.reviewStates.count()).toBe(2) // meaning + listening (default skills)
    const contexts = await contextsForItem(db, learner.id, 'jmdict-1')
    expect(contexts.map((c) => c.sentence)).toEqual(['雨が降る。', '雨の日。'])
    expect(contexts.every((c) => c.origin === 'learner')).toBe(true)
  })

  it('deleting a text keeps the sentences, without the link', async () => {
    const db = freshDb()
    await saveText(db, {
      id: 't1', origin: 'learner', learnerId: learner.id, title: 'a', text: '雨が降る。',
      createdAt: now.toISOString(), openedAt: now.toISOString(),
    })
    await saveWordWithSentence(db, context('c1', '雨が降る。', 't1'), ladderScheduler, now)
    await deleteText(db, learner.id, 't1')
    expect(await listTexts(db, learner.id)).toEqual([])
    const [kept] = await contextsForItem(db, learner.id, 'jmdict-1')
    expect(kept!.sentence).toBe('雨が降る。')
    expect(kept).not.toHaveProperty('textId')
  })

  it('lists texts most recently opened first', async () => {
    const db = freshDb()
    const text = (id: string, openedAt: string) => ({
      id, origin: 'learner' as const, learnerId: learner.id, title: id, text: id, createdAt: openedAt, openedAt,
    })
    await saveText(db, text('old', '2026-01-01T00:00:00Z'))
    await saveText(db, text('new', '2026-02-01T00:00:00Z'))
    expect((await listTexts(db, learner.id)).map((t) => t.id)).toEqual(['new', 'old'])
  })

  it('marks and unmarks known words without review cards', async () => {
    const db = freshDb()
    await markKnown(db, learner.id, 'jmdict-2', now)
    expect(await knownItemIds(db, learner.id)).toEqual(new Set(['jmdict-2']))
    expect(await db.reviewStates.count()).toBe(0)
    await unmarkKnown(db, learner.id, 'jmdict-2')
    expect(await knownItemIds(db, learner.id)).toEqual(new Set())
  })

  it('titles a text by its first line', () => {
    expect(titleFor('  今日は雨。\n明日は晴れ。')).toBe('今日は雨。')
    expect(titleFor('あ'.repeat(40))).toBe(`${'あ'.repeat(30)}…`)
  })
})
