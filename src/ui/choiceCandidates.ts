import type { Candidate } from '../domain/answers'
import { isLearnerCardId, type StudyItem, vocabStudyItem } from '../domain/decks'
import { kanjiIn } from '../domain/kanjidic'
import { findSimilarSounding, findWordsWithKanji } from './dictionary'

// Wrong-option candidates for one item, for different reasons:
// - deck: other items in the same deck (same topic)
// - kanji: common words sharing a kanji (look alike)
// - sound: common words whose reading starts the same way (sound alike)
// Learner cards only draw from their deck: they aren't dictionary words.
export const gatherCandidates = async (item: StudyItem, deckItems: StudyItem[]): Promise<Candidate[]> => {
  const out: Candidate[] = deckItems.filter((d) => d.id !== item.id).map((d) => ({ item: d, reason: 'deck' }))
  if (isLearnerCardId(item.id)) return out
  const kanjiWords = await Promise.all(kanjiIn(item.japanese ?? '').map((ch) => findWordsWithKanji(ch)))
  for (const entry of kanjiWords.flat()) out.push({ item: vocabStudyItem(entry), reason: 'kanji' })
  if (item.reading) {
    for (const entry of await findSimilarSounding(item.reading)) out.push({ item: vocabStudyItem(entry), reason: 'sound' })
  }
  return out
}
