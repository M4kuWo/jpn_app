import { missingReviewStates } from '../domain/reviewQueue'
import type { Scheduler } from '../domain/scheduler'
import type { DeckPack } from '../domain/deckPack'
import { defaultLayout } from '../domain/decks'
import type { Deck, FieldSource, LearnerCard } from '../domain/types'
import type { AppDb } from './db'

// Decks and the learner's own cards. A deck only lists item ids; the review
// queue stays one queue (reviewStates per item and skill), and a deck is a
// filter on it.

export const listDecks = async (db: AppDb, learnerId: string): Promise<Deck[]> =>
  (await db.decks.where('learnerId').equals(learnerId).toArray()).sort((a, b) => a.name.localeCompare(b.name))

export const getDeck = (db: AppDb, deckId: string) => db.decks.get(deckId)

const ensureReviewStates = async (
  db: AppDb,
  learnerId: string,
  itemIds: string[],
  skills: Deck['skills'],
  scheduler: Scheduler,
  now: Date,
) => {
  const existing = await db.reviewStates.where('learnerId').equals(learnerId).toArray()
  await db.reviewStates.bulkAdd(missingReviewStates(existing, learnerId, itemIds, skills, scheduler, now))
}

// Adds items to a deck (each once) and gives every item a review card for
// each of the deck's skills. Items already being reviewed keep their schedule.
export const addToDeck = (db: AppDb, deckId: string, itemIds: string[], scheduler: Scheduler, now: Date) =>
  db.transaction('rw', db.decks, db.reviewStates, async () => {
    const deck = await db.decks.get(deckId)
    if (!deck) throw new Error(`No deck "${deckId}"`)
    const merged = [...new Set([...deck.itemIds, ...itemIds])]
    await db.decks.put({ ...deck, itemIds: merged })
    await ensureReviewStates(db, deck.learnerId, merged, deck.skills, scheduler, now)
  })

// Takes an item out of the deck. Its review history stays (it may be saved
// or in another deck; it's the same item everywhere).
export const removeFromDeck = (db: AppDb, deckId: string, itemId: string) =>
  db.transaction('rw', db.decks, async () => {
    const deck = await db.decks.get(deckId)
    if (deck) await db.decks.put({ ...deck, itemIds: deck.itemIds.filter((id) => id !== itemId) })
  })

// Creates or updates a card and makes sure it's in its home deck.
export const saveCard = (db: AppDb, card: LearnerCard, scheduler: Scheduler, now: Date) =>
  db.transaction('rw', db.learnerCards, db.decks, db.reviewStates, async () => {
    const deck = await db.decks.get(card.homeDeckId)
    if (!deck) throw new Error(`No deck "${card.homeDeckId}"`)
    await db.learnerCards.put(card)
    const itemIds = deck.itemIds.includes(card.id) ? deck.itemIds : [...deck.itemIds, card.id]
    await db.decks.put({ ...deck, itemIds })
    await ensureReviewStates(db, deck.learnerId, itemIds, deck.skills, scheduler, now)
  })

export const getCards = async (db: AppDb, ids: string[]): Promise<Map<string, LearnerCard>> => {
  const found = await db.learnerCards.bulkGet(ids)
  return new Map(found.filter((c): c is LearnerCard => c !== undefined).map((c) => [c.id, c]))
}

// Everything stored about one item for this learner: review cards and
// history, notes, the "saved" mark, and its place in every deck.
const forgetItem = async (db: AppDb, learnerId: string, itemId: string) => {
  await db.reviewStates.where('[learnerId+itemId+skill]').between([learnerId, itemId, ''], [learnerId, itemId, '￿']).delete()
  await db.reviewLogs.where('[learnerId+itemId]').equals([learnerId, itemId]).delete()
  await db.notes.where('[learnerId+itemId]').equals([learnerId, itemId]).delete()
  await db.savedItems.delete([learnerId, itemId])
  const decks = await db.decks.where('learnerId').equals(learnerId).toArray()
  for (const d of decks) {
    if (d.itemIds.includes(itemId)) await db.decks.put({ ...d, itemIds: d.itemIds.filter((id) => id !== itemId) })
  }
}

const allTables = (db: AppDb) => [db.learnerCards, db.decks, db.reviewStates, db.reviewLogs, db.notes, db.savedItems]

// Deletes a learner card and everything stored about it (deletion control
// for the learner's own content).
export const deleteCard = (db: AppDb, cardId: string) =>
  db.transaction('rw', allTables(db), async () => {
    const card = await db.learnerCards.get(cardId)
    if (!card) return
    await forgetItem(db, card.learnerId, cardId)
    await db.learnerCards.delete(cardId)
  })

// Deletes a deck and the cards that live in it. Dictionary words it listed
// keep being reviewed unless `stopReviewingWords` is set; even then, words
// that are saved or in another deck are kept.
export const deleteDeck = (db: AppDb, deckId: string, options: { stopReviewingWords: boolean }) =>
  db.transaction('rw', allTables(db), async () => {
    const deck = await db.decks.get(deckId)
    if (!deck) return
    const cards = await db.learnerCards.where('homeDeckId').equals(deckId).toArray()
    for (const card of cards) {
      await forgetItem(db, deck.learnerId, card.id)
      await db.learnerCards.delete(card.id)
    }
    await db.decks.delete(deckId)
    if (!options.stopReviewingWords) return
    const otherDecks = await db.decks.where('learnerId').equals(deck.learnerId).toArray()
    const keep = new Set(otherDecks.flatMap((d) => d.itemIds))
    for (const itemId of deck.itemIds) {
      if (keep.has(itemId) || cards.some((c) => c.id === itemId)) continue
      if (await db.savedItems.get([deck.learnerId, itemId])) continue
      await db.reviewStates
        .where('[learnerId+itemId+skill]')
        .between([deck.learnerId, itemId, ''], [deck.learnerId, itemId, '￿'])
        .delete()
    }
  })

// Imports many cards into a deck in one transaction. Cards whose fields
// exactly match a card already in the deck (or earlier in the file) are
// skipped. Every imported value records where it came from.
// `linked`: rows that are dictionary words; they join the deck as the one
// dictionary item (one item per word), and their other fields are kept as
// the learner's note on it.
export const importCards = (
  db: AppDb,
  deckId: string,
  rows: Record<string, string>[],
  source: FieldSource,
  newId: () => string,
  scheduler: Scheduler,
  now: Date,
  linked: { itemId: string; noteText?: string }[] = [],
): Promise<{ added: number; linked: number; skipped: number }> =>
  db.transaction('rw', [db.learnerCards, db.decks, db.reviewStates, db.notes], async () => {
    const deck = await db.decks.get(deckId)
    if (!deck) throw new Error(`No deck "${deckId}"`)
    const key = (fields: Record<string, string>) =>
      JSON.stringify(Object.keys(fields).sort().filter((k) => fields[k]?.trim()).map((k) => [k, fields[k]!.trim()]))
    const existing = await db.learnerCards.where('homeDeckId').equals(deckId).toArray()
    const seen = new Set(existing.map((c) => key(c.fields)))
    const cards: LearnerCard[] = []
    let skipped = 0
    for (const fields of rows) {
      const k = key(fields)
      if (k === '[]' || seen.has(k)) {
        skipped++
        continue
      }
      seen.add(k)
      cards.push({
        id: `card-${newId()}`,
        kind: 'learnerCard',
        origin: 'learner',
        learnerId: deck.learnerId,
        homeDeckId: deckId,
        fields,
        sources: Object.fromEntries(Object.keys(fields).map((name) => [name, source])),
        tags: [],
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      })
    }
    await db.learnerCards.bulkAdd(cards)
    // First row per word wins (a Map would keep the last).
    const firstPerItem = linked.filter((l, i) => linked.findIndex((x) => x.itemId === l.itemId) === i)
    const newLinks = firstPerItem.filter((l) => !deck.itemIds.includes(l.itemId))
    skipped += linked.length - newLinks.length
    for (const l of newLinks) {
      if (!l.noteText) continue
      await db.notes.add({
        id: newId(),
        learnerId: deck.learnerId,
        itemId: l.itemId,
        kind: 'note',
        text: l.noteText,
        updatedAt: now.toISOString(),
      })
    }
    const itemIds = [...deck.itemIds, ...cards.map((c) => c.id), ...newLinks.map((l) => l.itemId)]
    await db.decks.put({ ...deck, itemIds })
    await ensureReviewStates(db, deck.learnerId, itemIds, deck.skills, scheduler, now)
    return { added: cards.length, linked: newLinks.length, skipped }
  })

// Adds a deck pack as a new deck of the learner's: dictionary words by
// reference, the pack's own cards as learner cards with their recorded
// sources. Returns the existing deck instead if this pack was added before.
export const addDeckPack = (
  db: AppDb,
  learnerId: string,
  pack: DeckPack,
  newId: () => string,
  scheduler: Scheduler,
  now: Date,
): Promise<{ deckId: string; added: boolean }> =>
  db.transaction('rw', db.decks, db.learnerCards, db.reviewStates, async () => {
    const decks = await db.decks.where('learnerId').equals(learnerId).toArray()
    const existing = decks.find((d) => d.fromPack?.id === pack.id)
    if (existing) return { deckId: existing.id, added: false }
    const deckId = `deck-${newId()}`
    const cards: LearnerCard[] = (pack.cards ?? []).map((c) => ({
      id: `card-${newId()}`,
      kind: 'learnerCard',
      origin: 'learner',
      learnerId,
      homeDeckId: deckId,
      fields: c.fields,
      sources: c.sources,
      tags: [],
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    }))
    const deck: Deck = {
      id: deckId,
      learnerId,
      name: pack.name,
      ...(pack.goal && { goal: pack.goal }),
      itemIds: [...new Set(pack.words), ...cards.map((c) => c.id)],
      skills: pack.skills,
      layout: pack.layout ?? defaultLayout,
      ...(pack.answerMode && { answerMode: pack.answerMode }),
      ...(pack.madeOnRequest && { madeOnRequest: pack.madeOnRequest }),
      fromPack: { id: pack.id, ...(pack.rule && { rule: pack.rule }) },
    }
    await db.learnerCards.bulkAdd(cards)
    await db.decks.put(deck)
    await ensureReviewStates(db, learnerId, deck.itemIds, deck.skills, scheduler, now)
    return { deckId, added: true }
  })
