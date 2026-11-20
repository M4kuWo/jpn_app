import type { ContentMeta, VocabEntry } from '../domain/types'

// PLACEHOLDER CONTENT for development only. Written by Claude for the café
// vertical slice; NOT checked by a fluent Japanese reviewer. Register labels
// and usage notes are provisional. Replace with reviewed or licensed data
// (e.g. a JMdict subset) before anything is taught as fact.

const placeholder: ContentMeta = {
  origin: 'authored',
  source: 'original',
  level: 'beginner-1',
  reviewStatus: 'placeholder',
}

const entry = (
  id: string,
  writing: string,
  kana: string,
  glosses: string[],
  partOfSpeech: string[],
  extra: Partial<VocabEntry['senses'][number]> = {},
): VocabEntry => ({
  id,
  kind: 'vocab',
  writings: [{ text: writing, common: true }],
  readings: [{ kana }],
  senses: [{ glosses, partOfSpeech, register: [], ...extra }],
  kanjiIds: [],
  exampleIds: [],
  meta: placeholder,
})

export const placeholderDictionary: VocabEntry[] = [
  entry('vocab-coffee', 'コーヒー', 'コーヒー', ['coffee'], ['noun']),
  entry('vocab-water', '水', 'みず', ['water'], ['noun'], {
    usageNote: 'When asking for water in a restaurant, お水 (おみず) is common.',
  }),
  entry('vocab-tea', 'お茶', 'おちゃ', ['tea', 'green tea'], ['noun'], {
    usageNote: 'お is a polite prefix; お茶 is the usual everyday form.',
  }),
  entry('vocab-kudasai', 'ください', 'ください', ['please give me', 'please'], ['expression'], {
    register: ['polite'],
    usageNote: 'Used after を when asking for something: コーヒーをください.',
  }),
  entry('vocab-onegaishimasu', 'お願いします', 'おねがいします', ['please', 'I would like'], ['expression'], {
    register: ['polite'],
    usageNote: 'Common when ordering or making a request: コーヒーをお願いします.',
  }),
  entry('vocab-ikura', 'いくら', 'いくら', ['how much'], ['adverb', 'noun'], {
    usageNote: 'Ask a price with いくらですか.',
  }),
  entry('vocab-kore', 'これ', 'これ', ['this', 'this one'], ['pronoun'], {
    usageNote: 'Something near the speaker.',
  }),
  entry('vocab-kissaten', '喫茶店', 'きっさてん', ['coffee shop', 'café'], ['noun'], {
    usageNote: 'Often suggests a traditional-style café.',
  }),
  entry('vocab-sumimasen', 'すみません', 'すみません', ['excuse me', 'sorry'], ['expression'], {
    register: ['polite'],
    usageNote: 'Also used to get a staff member’s attention.',
  }),
  entry('vocab-hitotsu', '一つ', 'ひとつ', ['one (thing)'], ['numeral']),
]

export const findEntry = (id: string) => placeholderDictionary.find((e) => e.id === id)
