import { cardStudyItem, isLearnerCardId, layoutOf, type StudyItem, vocabStudyItem } from '../domain/decks'
import type { Deck } from '../domain/types'
import { getCards } from '../storage/deckStore'
import { appDb } from './appDb'
import { findEntries } from './dictionary'

// Turns item ids (dictionary words and learner cards, mixed) into study
// items. Ids that can't be resolved (e.g. dictionary not on this device)
// are simply missing from the map.
export const loadStudyItems = async (ids: string[]): Promise<Map<string, StudyItem>> => {
  const unique = [...new Set(ids)]
  const cardIds = unique.filter(isLearnerCardId)
  const [entries, cards] = await Promise.all([findEntries(unique.filter((id) => !isLearnerCardId(id))), getCards(appDb, cardIds)])
  const homeIds = [...new Set([...cards.values()].map((c) => c.homeDeckId))]
  const decks = new Map(
    (await appDb.decks.bulkGet(homeIds)).filter((d): d is Deck => d !== undefined).map((d) => [d.id, d]),
  )
  const items = new Map<string, StudyItem>()
  for (const [id, entry] of entries) items.set(id, vocabStudyItem(entry))
  for (const [id, card] of cards) {
    const deck = decks.get(card.homeDeckId)
    items.set(id, cardStudyItem(card, layoutOf(deck), deck))
  }
  return items
}
