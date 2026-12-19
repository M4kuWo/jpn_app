// Core data model. See docs/technical-direction.md section 3.
// Key idea: one item, many contexts. Lessons, decks and saved lists point at
// items by id; review state is per (learner, item, skill), so there is one queue.

// ---- App-authored content ----

export type ReviewStatus = 'placeholder' | 'unreviewed' | 'reviewed'

// Content kind (docs/conventions/content.md, "Content kinds"): who vouches for
// a piece of content and how the UI labels it.
export type ContentOrigin = 'rule' | 'openData' | 'learner' | 'authored' | 'thirdParty'

// Attached to every piece of app content. The `origin` decides the rest
// (docs/conventions/content.md, "Content kinds"):
// - open data and third-party content always name their licence and version
//   and can never carry our own review status ("reviewed by us" is
//   impossible to express for them);
// - rule-generated, authored and learner content carry a review status.
type MetaCommon = {
  source: string // 'original', 'JMdict', ...
  level?: string
  generatedBy?: { tool: string; prompt?: string; date: string } // AI-made content
}

export type ContentMeta =
  | (MetaCommon & {
      origin: 'openData' | 'thirdParty'
      license: string // e.g. 'CC BY-SA 4.0'
      sourceVersion: string // e.g. JMdict release date '2026-11-20'
      sourceUrl: string
    })
  | (MetaCommon & {
      origin: 'rule' | 'authored' | 'learner'
      license?: string
      reviewStatus: ReviewStatus
      reviewedBy?: string
    })

// A tag exactly as the source dictionary gives it (JMdict "misc", "field",
// "dial" codes), shown in its own "dictionary tags" area and never mapped
// into our reviewed `register` labels.
export type SourceTag = {
  kind: 'misc' | 'field' | 'dialect'
  code: string // e.g. 'col', 'male', 'sumo', 'ksb'
  text: string // the source's own description, e.g. 'colloquial'
}

export type RegisterLabel =
  | 'polite'
  | 'honorific'
  | 'humble'
  | 'neutral'
  | 'casual'
  | 'slang'
  | 'rude'
  | 'written'
  | 'spoken'
  | 'dated'
  | 'regional'
  | 'online'

export type ItemKind = 'vocab' | 'kanji' | 'grammar' | 'kana'

export type VocabEntry = {
  id: string
  kind: 'vocab'
  writings: { text: string; common: boolean; info?: string[] }[] // info: e.g. 'ateji (phonetic) reading'
  readings: {
    kana: string
    common?: boolean
    pitchAccent?: number // downstep mora index
    appliesTo?: string[] // only these writings use this reading (JMdict re_restr)
    info?: string[]
  }[]
  senses: {
    glosses: string[]
    partOfSpeech: string[]
    register: RegisterLabel[] // our own human-reviewed labels only; [] for open data
    usageNote?: string // our own note (authored content)
    sourceTags?: SourceTag[] // open data's own tags, shown separately
    sourceNote?: string // open data's own sense note (JMdict s_inf)
    seeAlso?: string[] // cross-references as the source writes them
    appliesTo?: string[] // sense only for these writings/readings
  }[]
  kanjiIds: string[]
  exampleIds: string[]
  frequencyRank?: number // lower = more common, from the source's priority tags
  meta: ContentMeta
}

export type Kanji = {
  id: string // 'kanji-水'
  kind: 'kanji'
  character: string
  onReadings: string[] // katakana
  kunReadings: string[] // hiragana; "." marks okurigana, "-" a prefix/suffix (KANJIDIC2 convention)
  nameReadings?: string[] // nanori: readings used in names
  meanings: string[]
  strokeCount?: number
  grade?: number // KANJIDIC2 code: 1-6 Kyōiku grade, 8 Jōyō, 9-10 Jinmeiyō
  frequencyRank?: number // 1-2,500, newspaper survey (KANJIDIC2)
  oldJlptLevel?: number // FORMER 4-level JLPT (before 2010), 4 = easiest
  radicalNumber?: number // classical (Kangxi) radical
  vocabIds: string[]
  meta: ContentMeta
}

export type GrammarPoint = {
  id: string
  kind: 'grammar'
  title: string
  pattern: string
  explanation: string
  register: RegisterLabel[]
  exampleIds: string[]
  meta: ContentMeta
}

export type KanaChar = {
  id: string
  kind: 'kana'
  character: string
  romaji: string
  script: 'hiragana' | 'katakana'
  meta: ContentMeta
}

export type LearningItem = VocabEntry | Kanji | GrammarPoint | KanaChar

export type Example = {
  id: string
  // Each segment can carry furigana and link to the item it represents (tap target).
  segments: { text: string; reading?: string; itemId?: string }[]
  translation: string
  context?: { speaker: string; listener: string; situation: string }
  register: RegisterLabel[]
  audioId?: string
  meta: ContentMeta
}

export type Audio = {
  id: string
  uri: string
  voice: string
  synthetic: boolean // synthetic audio must always be labeled as such
  meta: ContentMeta
}

export type LessonStep =
  | { type: 'dialogue'; exampleIds: string[] }
  | { type: 'explanation'; grammarId: string }
  | { type: 'practice'; itemIds: string[] }
  | { type: 'listening'; exampleIds: string[] }
  | { type: 'production'; prompt: string; acceptedAnswers: string[] }

export type Lesson = {
  id: string
  canDo: string // "I can order a drink and ask the price"
  steps: LessonStep[]
  itemIds: string[]
  meta: ContentMeta
}

// ---- Learner-owned data (never mixed with app-authored facts) ----

export type Learner = {
  id: string
  goal: 'travel' | 'reading' | 'work' | 'jlpt' | 'custom'
  level: string
  dailyReviewTarget: number
  // Optional so profiles saved before T3d stay valid; absent = 'ladder'.
  scheduling?: SchedulingChoice
  display: {
    script: 'kana' | 'kanjiFurigana' | 'gradual'
    romaji: boolean
    // Optional so profiles saved before these settings existed stay valid.
    theme?: ThemeSetting
    learnFont?: LearnFont
    motion?: MotionSetting
    sounds?: boolean // answer sounds; absent = on
  }
}

export type ThemeSetting = 'system' | 'light' | 'dark'

// system: animate unless the device asks for reduced motion; reduced: never.
export type MotionSetting = 'system' | 'reduced'

// ladder: fixed steps (1, 3, 7, 16, … days); fsrs: adapts to your memory.
export type SchedulingChoice = 'ladder' | 'fsrs'

// Typeface for the characters being learned (quiz tiles, chart, prompts).
export type LearnFont = 'textbook' | 'sans' | 'serif' | 'rounded' | 'handwritten'

export type SavedItem = {
  learnerId: string
  itemId: string
  savedAt: string
  tags: string[]
  sourceContext?: {
    type: 'lesson' | 'reading' | 'dictionary'
    refId: string
    exampleId?: string
  }
}

export type LearnerNote = {
  id: string
  learnerId: string
  itemId: string
  kind: 'note' | 'mnemonic'
  text: string
  updatedAt: string
}

export type Skill = 'meaning' | 'reading' | 'listening' | 'production'

export type Deck = {
  id: string
  learnerId: string
  name: string
  goal?: string
  itemIds: string[] // references, never copies: dictionary ids and learner card ids
  skills: Skill[] // which skills this deck practises
  // Optional so decks saved before T3a stay valid.
  layout?: CardLayout // fields of this deck's own cards
  answerMode?: AnswerMode // how deck sessions are answered; default 'flip'
  // Set when Claude made the deck at the learner's request (content.md,
  // kind 3): the deck is labelled "made by Claude on request, check against
  // the source", and each field value records its own source.
  madeOnRequest?: { by: string; date: string; request?: string }
  // Set when the deck was added from a deck pack (src/domain/deckPack.ts),
  // so the same pack isn't added twice.
  fromPack?: { id: string; rule?: string }
}

// flip: reveal and grade yourself; choice: 4 options; typed: type the
// answer; auto: choice while an item is new or weak, typing once stronger;
// write: "say it in Japanese" cards are answered by writing the word with
// pen or finger; mixed: each card gets one of choice, typing or writing.
export type AnswerMode = 'flip' | 'choice' | 'typed' | 'auto' | 'write' | 'mixed'

// Anki-style note type: named fields, which side shows them, and an
// optional role so question types know what to ask (e.g. show `japanese`,
// ask for `meaning`).
export type FieldRole = 'japanese' | 'reading' | 'meaning'

export type CardLayout = {
  fields: { name: string; role?: FieldRole }[]
  front: string[] // field names shown on the front
  back: string[] // field names shown on the back
}

// Where one field value came from (content.md: decks made on request record
// it per field). Absent = typed by the learner.
export type FieldSource =
  | { kind: 'learner' }
  | { kind: 'copied'; source: string; license?: string; ref?: string } // e.g. JMdict, with entry id
  | { kind: 'aiWritten'; generatedBy: { tool: string; prompt?: string; date: string } }
  | { kind: 'imported'; from: string } // e.g. 'Anki: Core 2k.apkg', 'CSV: pokemon.csv'

// Learner content (kind 3): a card for something not in the dictionary
// (a Pokémon name, a line from a game). Its own type, never a VocabEntry,
// so it can't be mistaken for app content.
export type LearnerCard = {
  id: string // 'card-…'
  kind: 'learnerCard'
  origin: 'learner'
  learnerId: string
  homeDeckId: string // the deck whose layout names its fields; other decks may also list it
  fields: Record<string, string> // field name → value (names from the home deck's layout)
  sources?: Record<string, FieldSource>
  tags: string[]
  createdAt: string
  updatedAt: string
}

// ---- Reading helper (T4) ----

// A text the learner pasted into the reading helper (kind 3: learner
// content). Stays on this device and in their backup; never distributed.
export type ReadingText = {
  id: string
  origin: 'learner'
  learnerId: string
  title: string // first line, or what the learner typed
  text: string
  createdAt: string
  openedAt: string
}

// A sentence the learner met a word in, attached to the ONE item for that
// word (no copy of the word is made). Shown on the word's page and on the
// back of its review cards. Learner content: the sentence is theirs.
export type ItemContext = {
  id: string
  origin: 'learner'
  learnerId: string
  itemId: string
  sentence: string
  highlight: { start: number; end: number } // the word's position in the sentence
  textId?: string // the reading text it came from, if it still exists
  addedAt: string
}

// "I already know this word": counts as known for reading coverage without
// adding review cards. Not a queue; just a mark the learner can remove.
export type KnownWord = {
  learnerId: string
  itemId: string
  markedAt: string
}

// ---- Kana quiz practice ----

// writeKana (2026-12-06): see romaji, write the kana with pen or finger.
export type KanaQuestionType = 'kanaToRomaji' | 'romajiToKana' | 'typeRomaji' | 'listening' | 'writeKana'

// One answered kana quiz question (learner data, append-only). Practice
// history only: it feeds per-kana stats and the "weak kana" focus, and does
// not schedule anything, so it is not a second review queue.
export type KanaQuizAttempt = {
  learnerId: string
  kanaId: string // e.g. 'kana-shi'; with `script` identifies し or シ
  script: 'hiragana' | 'katakana'
  questionType: KanaQuestionType
  correct: boolean
  chosenKanaId?: string // multiple choice: the option picked (for confusion stats)
  typed?: string // typed answers: exactly what was typed
  overridden?: boolean // learner marked a wrong typed answer as a typo
  responseMs: number
  answeredAt: string // ISO timestamp
}

// ---- Review ----

export type Grade = 'again' | 'hard' | 'good' | 'easy'

// One row per learner + item + skill. `schedulerData` belongs to whichever
// scheduler created it; `schedulerId` says which one, so we can migrate later.
export type ReviewState = {
  learnerId: string
  itemId: string
  skill: Skill
  due: string // ISO timestamp
  schedulerId: string
  schedulerData: unknown
}

// Append-only. Keeping every answer lets a future scheduler (e.g. FSRS)
// be fitted from real history.
export type ReviewLog = {
  learnerId: string
  itemId: string
  skill: Skill
  reviewedAt: string
  grade: Grade
}
