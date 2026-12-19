// testHelpers first: it installs the in-memory IndexedDB before Dexie loads.
import { freshDb, learner, now } from './testHelpers'
import { describe, expect, it } from 'vitest'
import { deckFilter, defaultLayout } from '../domain/decks'
import { ladderScheduler } from '../domain/scheduler'
import type { Deck, LearnerCard } from '../domain/types'
import type { AppDb } from './db'
import { addDeckPack, addToDeck, deleteCard, deleteDeck, getCards, importCards, listDecks, removeFromDeck, saveCard } from './deckStore'
import { loadDueReviews, putNote, recordReview, saveDeck, saveItem } from './learnerStore'
import { exportLearnerData, importLearnerData } from './backup'

const deck = (id: string, extra: Partial<Deck> = {}): Deck => ({
  id, learnerId: learner.id, name: id, itemIds: [], skills: ['meaning'], layout: defaultLayout, ...extra,
})

const card = (id: string, homeDeckId: string, japanese = 'ピカチュウ'): LearnerCard => ({
  id, kind: 'learnerCard', origin: 'learner', learnerId: learner.id, homeDeckId,
  fields: { Japanese: japanese, Reading: 'ぴかちゅう', Meaning: 'Pikachu' }, tags: [],
  createdAt: now.toISOString(), updatedAt: now.toISOString(),
})

const setup = async (): Promise<AppDb> => {
  const db = freshDb()
  await db.learners.put(learner)
  await saveDeck(db, deck('deck-pokemon'), ladderScheduler, now)
  await saveDeck(db, deck('deck-food', { skills: ['meaning', 'listening'] }), ladderScheduler, now)
  return db
}

const states = async (db: AppDb, itemId: string) =>
  (await db.reviewStates.toArray()).filter((s) => s.itemId === itemId).map((s) => s.skill).sort()

describe('decks', () => {
  it("lists a learner's decks by name", async () => {
    const db = await setup()
    expect((await listDecks(db, learner.id)).map((d) => d.id)).toEqual(['deck-food', 'deck-pokemon'])
  })

  it('a word in two decks is one item with one review card per skill', async () => {
    const db = await setup()
    await addToDeck(db, 'deck-pokemon', ['jmdict-1371260'], ladderScheduler, now)
    await addToDeck(db, 'deck-food', ['jmdict-1371260', 'jmdict-1371260'], ladderScheduler, now)
    expect((await db.decks.get('deck-food'))!.itemIds).toEqual(['jmdict-1371260'])
    expect(await states(db, 'jmdict-1371260')).toEqual(['listening', 'meaning'])
  })

  it('studying a deck shows only its own skills for shared words', async () => {
    const db = await setup()
    await saveDeck(db, deck('deck-production', { skills: ['production'] }), ladderScheduler, now)
    await addToDeck(db, 'deck-food', ['jmdict-1371260'], ladderScheduler, now)
    await addToDeck(db, 'deck-production', ['jmdict-1371260'], ladderScheduler, now)
    const production = (await db.decks.get('deck-production'))!
    expect((await loadDueReviews(db, learner.id, now, deckFilter(production))).map((s) => s.skill)).toEqual(['production'])
  })

  it('removing a word from a deck keeps its review history', async () => {
    const db = await setup()
    await addToDeck(db, 'deck-food', ['jmdict-1371260'], ladderScheduler, now)
    await removeFromDeck(db, 'deck-food', 'jmdict-1371260')
    expect((await db.decks.get('deck-food'))!.itemIds).toEqual([])
    expect(await states(db, 'jmdict-1371260')).toEqual(['listening', 'meaning'])
  })
})

describe('learner cards', () => {
  it('saving a card puts it in its home deck and the review queue', async () => {
    const db = await setup()
    await saveCard(db, card('card-1', 'deck-pokemon'), ladderScheduler, now)
    expect((await db.decks.get('deck-pokemon'))!.itemIds).toEqual(['card-1'])
    expect((await loadDueReviews(db, learner.id, now)).map((s) => s.itemId)).toEqual(['card-1'])
    // Editing doesn't duplicate it.
    await saveCard(db, { ...card('card-1', 'deck-pokemon'), fields: { Japanese: 'イーブイ' } }, ladderScheduler, now)
    expect((await db.decks.get('deck-pokemon'))!.itemIds).toEqual(['card-1'])
    expect((await getCards(db, ['card-1'])).get('card-1')!.fields.Japanese).toBe('イーブイ')
  })

  it('deleting a card removes everything stored about it', async () => {
    const db = await setup()
    await saveCard(db, card('card-1', 'deck-pokemon'), ladderScheduler, now)
    await addToDeck(db, 'deck-food', ['card-1'], ladderScheduler, now)
    await recordReview(db, { learnerId: learner.id, itemId: 'card-1', skill: 'meaning' }, 'good', ladderScheduler, now)
    await putNote(db, { id: 'n1', learnerId: learner.id, itemId: 'card-1', kind: 'note', text: 'yellow', updatedAt: now.toISOString() })
    await deleteCard(db, 'card-1')
    expect(await db.learnerCards.count()).toBe(0)
    expect(await db.reviewStates.count()).toBe(0)
    expect(await db.reviewLogs.count()).toBe(0)
    expect(await db.notes.count()).toBe(0)
    expect((await db.decks.get('deck-food'))!.itemIds).toEqual([])
  })
})

describe('deleting a deck', () => {
  const filled = async () => {
    const db = await setup()
    await saveCard(db, card('card-1', 'deck-pokemon'), ladderScheduler, now)
    await addToDeck(db, 'deck-pokemon', ['jmdict-only-here', 'jmdict-also-saved', 'jmdict-in-food'], ladderScheduler, now)
    await addToDeck(db, 'deck-food', ['jmdict-in-food'], ladderScheduler, now)
    await saveItem(db, { learnerId: learner.id, itemId: 'jmdict-also-saved', savedAt: now.toISOString(), tags: [] }, ladderScheduler, now)
    return db
  }

  it('deletes its own cards but keeps reviewing its words by default', async () => {
    const db = await filled()
    await deleteDeck(db, 'deck-pokemon', { stopReviewingWords: false })
    expect(await db.decks.get('deck-pokemon')).toBeUndefined()
    expect(await db.learnerCards.count()).toBe(0)
    expect(await states(db, 'card-1')).toEqual([])
    expect(await states(db, 'jmdict-only-here')).toEqual(['meaning'])
  })

  it('can stop reviewing its words, except saved ones and ones in other decks', async () => {
    const db = await filled()
    await deleteDeck(db, 'deck-pokemon', { stopReviewingWords: true })
    expect(await states(db, 'jmdict-only-here')).toEqual([])
    expect(await states(db, 'jmdict-also-saved')).not.toEqual([])
    expect(await states(db, 'jmdict-in-food')).not.toEqual([])
  })
})

describe('importing cards', () => {
  it('adds cards with their source, skips duplicates and empty rows, and queues them once', async () => {
    const db = await setup()
    await saveCard(db, card('card-old', 'deck-pokemon'), ladderScheduler, now)
    let n = 0
    const result = await importCards(
      db,
      'deck-pokemon',
      [
        { Japanese: 'ピカチュウ', Reading: 'ぴかちゅう', Meaning: 'Pikachu' }, // same as card-old
        { Japanese: 'イーブイ', Meaning: 'Eevee' },
        { Japanese: 'イーブイ', Meaning: 'Eevee ' }, // duplicate after trimming
        { Japanese: ' ', Meaning: '' }, // empty
      ],
      { kind: 'imported', from: 'CSV: pokemon.csv' },
      () => `n${n++}`,
      ladderScheduler,
      now,
    )
    expect(result).toEqual({ added: 1, linked: 0, skipped: 3 })
    const imported = (await db.learnerCards.toArray()).find((c) => c.fields.Japanese === 'イーブイ')!
    expect(imported.sources?.Meaning).toEqual({ kind: 'imported', from: 'CSV: pokemon.csv' })
    expect((await db.decks.get('deck-pokemon'))!.itemIds).toEqual(['card-old', imported.id])
    expect(await states(db, imported.id)).toEqual(['meaning'])
  })
})

describe('importing words that are in the dictionary', () => {
  it('adds the dictionary item once, with the extra fields as a note', async () => {
    const db = await setup()
    let n = 0
    const result = await importCards(
      db, 'deck-food', [], { kind: 'imported', from: 'Anki: food.apkg' }, () => `id${n++}`, ladderScheduler, now,
      [
        { itemId: 'jmdict-1371260', noteText: 'Imported from Anki (food.apkg). Notes: cold water' },
        { itemId: 'jmdict-1371260' }, // listed twice in the file
      ],
    )
    expect(result).toEqual({ added: 0, linked: 1, skipped: 1 })
    expect((await db.decks.get('deck-food'))!.itemIds).toEqual(['jmdict-1371260'])
    expect((await db.notes.toArray()).map((x) => x.text)).toEqual(['Imported from Anki (food.apkg). Notes: cold water'])
    expect(await states(db, 'jmdict-1371260')).toEqual(['listening', 'meaning'])
  })
})

describe('backup of cards', () => {
  it('round-trips decks with layouts and cards', async () => {
    const db = await setup()
    await saveCard(db, card('card-1', 'deck-pokemon'), ladderScheduler, now)
    const backup = await exportLearnerData(db, learner.id, now)
    expect(backup.learnerCards).toHaveLength(1)
    const other = freshDb()
    await importLearnerData(other, JSON.parse(JSON.stringify(backup)))
    expect(await exportLearnerData(other, learner.id, now)).toEqual(backup)
  })
})

describe('deck packs', () => {
  it('adds a pack once: words by reference, cards with their sources, review cards for each skill', async () => {
    const db = await freshDb()
    let n = 0
    const id = () => String(n++)
    const pack = {
      format: 'jpn-app-deck-pack' as const, version: 1 as const, id: 'pokemon-gen1', name: 'Pokémon', skills: ['meaning' as const, 'reading' as const],
      origin: 'madeOnRequest' as const, madeOnRequest: { by: 'Claude', date: '2026-12-06' },
      words: ['jmdict-1'],
      layout: { fields: [{ name: 'Japanese' }, { name: 'English' }], front: ['Japanese'], back: ['English'] },
      cards: [{ fields: { Japanese: 'ピカチュウ', English: 'Pikachu' }, sources: { Japanese: { kind: 'aiWritten' as const, generatedBy: { tool: 'Claude', date: '2026-12-06' } }, English: { kind: 'aiWritten' as const, generatedBy: { tool: 'Claude', date: '2026-12-06' } } } }],
    }
    const first = await addDeckPack(db, learner.id, pack, id, ladderScheduler, now)
    expect(first.added).toBe(true)
    const deck = (await listDecks(db, learner.id))[0]!
    expect(deck.itemIds).toHaveLength(2)
    expect(deck.madeOnRequest?.by).toBe('Claude')
    const cards = await getCards(db, deck.itemIds)
    expect([...cards.values()][0]!.sources?.Japanese?.kind).toBe('aiWritten')
    expect(await db.reviewStates.count()).toBe(4) // 2 items × 2 skills
    const again = await addDeckPack(db, learner.id, pack, id, ladderScheduler, now)
    expect(again).toEqual({ deckId: first.deckId, added: false })
    expect(await listDecks(db, learner.id)).toHaveLength(1)
  })
})
