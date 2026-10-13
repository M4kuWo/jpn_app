# Technical direction

Status: proposed and **approved 2026-10-13**. The user uses Android; the goal
is native iOS + Android apps eventually, but web-first (PWA) for now and port
later (Capacitor or Expo, reusing `src/domain/`). Answers the brief's "First task
for Claude". Nothing here has been built yet.

## 1. Inventory

- Repo: only methodology/docs files (CLAUDE.md, docs/, scripts/read_full.py).
  No app code, no package.json.
- Machine: MacBook Pro M1 Pro, 32 GB, macOS 15.6.1. Node 26.7, npm 11.19,
  git, Python 3, Docker, VS Code and Cursor.
- Not installed: Xcode (only Command Line Tools), Android SDK, CocoaPods.
  So native iOS/Android builds aren't possible locally today without large
  installs (Xcode ~15+ GB).

## 2. First vertical slice: "Ordering at a café"

One practical lesson, end to end:

1. **Onboarding (minimal):** goal (fixed: travel/everyday), script display
   (kana only / kanji + furigana), romaji on/off, daily review target.
2. **Lesson:** can-do objective ("I can order a drink and ask the price"),
   a short dialogue (6-8 target items), plain-English explanation of one
   grammar point (e.g. 〜をください vs 〜をお願いします), one register note.
3. **Listening:** sentence-level playback with replay and slow speed. MVP audio
   = device text-to-speech (free, offline-capable on Apple devices), labeled
   *synthetic, unreviewed*. Swappable for human recordings later.
4. **Production:** bounded task, no AI: choose the appropriate phrase for a
   situation, then type a short order (romaji auto-converts to kana).
   Feedback from a list of accepted answers with explanations.
5. **Dictionary:** tap any word → entry (readings, meanings, kanji, examples,
   register labels) → save, tag, add a private note/mnemonic. Saved item keeps
   its source context (this lesson, this sentence).
6. **Review:** one queue, two prompt types for the MVP: meaning recognition
   (Japanese → meaning) and listening recognition (audio → meaning).
7. **Export/import:** JSON backup of saved items, notes, decks, review state.
   This is also the first "same item on phone and computer" path; a small
   sync server is a later step.

All Japanese in the slice is **placeholder, unreviewed** until a fluent
reviewer checks it (see CLAUDE.md guardrails).

## 3. Data model (TypeScript sketch)

Key idea: **one item, many contexts.** A word exists once; lessons, decks,
saved lists and examples point at it. Review state is per (learner, item,
skill), so there's exactly one queue.

```ts
type ReviewStatus = 'placeholder' | 'unreviewed' | 'reviewed'

// Attached to every piece of app-authored content
type ContentMeta = {
  source: string            // 'original', 'JMdict', ...
  license?: string
  level?: string            // e.g. 'beginner-1'
  reviewStatus: ReviewStatus
  reviewedBy?: string
  generatedBy?: { tool: string; prompt?: string; date: string }  // AI content
}

type RegisterLabel = 'polite' | 'honorific' | 'humble' | 'neutral' | 'casual'
  | 'slang' | 'rude' | 'written' | 'spoken' | 'dated' | 'regional' | 'online'

type ItemKind = 'vocab' | 'kanji' | 'grammar' | 'kana'

type VocabEntry = {
  id: string; kind: 'vocab'
  writings: { text: string; common: boolean }[]      // 喫茶店, コーヒー
  readings: { kana: string; pitchAccent?: number }[]
  senses: { glosses: string[]; partOfSpeech: string[];
            register: RegisterLabel[]; usageNote?: string }[]
  kanjiIds: string[]; exampleIds: string[]
  meta: ContentMeta
}

type Kanji = {
  id: string; kind: 'kanji'; character: string
  onReadings: string[]; kunReadings: string[]; meanings: string[]
  vocabIds: string[]; meta: ContentMeta
}

type GrammarPoint = {
  id: string; kind: 'grammar'; title: string; pattern: string
  explanation: string; register: RegisterLabel[]
  exampleIds: string[]; meta: ContentMeta
}

type Example = {
  id: string
  segments: { text: string; reading?: string; itemId?: string }[]  // furigana + tap targets
  translation: string
  context?: { speaker: string; listener: string; situation: string }
  register: RegisterLabel[]
  audioId?: string
  meta: ContentMeta
}

type Audio = {
  id: string; uri: string; voice: string
  synthetic: boolean; meta: ContentMeta
}

type Lesson = {
  id: string; canDo: string
  steps: LessonStep[]        // dialogue | explanation | practice | listening | production
  itemIds: string[]; meta: ContentMeta
}

// ---- Learner-owned data (never mixed with app-authored facts) ----

type Learner = {
  id: string; goal: 'travel' | 'reading' | 'work' | 'jlpt' | 'custom'
  level: string; dailyReviewTarget: number
  display: { script: 'kana' | 'kanjiFurigana' | 'gradual'; romaji: boolean }
}

type SavedItem = {
  learnerId: string; itemId: string; savedAt: string; tags: string[]
  sourceContext?: { type: 'lesson' | 'reading' | 'dictionary';
                    refId: string; exampleId?: string }
}

type LearnerNote = {
  id: string; learnerId: string; itemId: string
  kind: 'note' | 'mnemonic'; text: string; updatedAt: string
}

type Deck = {
  id: string; learnerId: string; name: string; goal?: string
  itemIds: string[]             // references, never copies
  skills: Skill[]               // which skills this deck emphasizes
}

type Skill = 'meaning' | 'reading' | 'listening' | 'production'

type ReviewState = {           // one row per learner + item + skill
  learnerId: string; itemId: string; skill: Skill
  due: string; schedulerData: unknown   // owned by the scheduler implementation
}

type ReviewLog = {             // append-only; lets us switch to FSRS later
  learnerId: string; itemId: string; skill: Skill
  reviewedAt: string; grade: 'again' | 'hard' | 'good' | 'easy'
}

interface Scheduler {
  initial: (now: Date) => { due: Date; data: unknown }
  next: (data: unknown, grade: ReviewLog['grade'], now: Date) =>
    { due: Date; data: unknown }
}
```

Decks are *views* over the single queue (which items, which skills), not
separate queues.

## 4. Architecture options

Constraints from the brief: iOS + Android + first-class web/desktop, offline,
audio playback and recording, local storage, sync later, accessibility,
TypeScript preferred. Plus this machine: no Xcode or Android SDK.

| | PWA (React + Vite) | Expo (React Native + web) | Capacitor (web app in native shell) | Flutter |
|---|---|---|---|---|
| Language | TypeScript | TypeScript | TypeScript | Dart (off-brief) |
| Try on phone today | Yes, browser / add to home screen | Yes, via Expo Go app | Needs Xcode / Android Studio | Needs SDKs |
| Desktop/web quality | Best (it *is* web) | OK; dense editing & long reading are weaker | Best (same web code) | OK |
| Offline + storage | Service worker + IndexedDB; iOS may evict data for non-installed sites | Native SQLite, robust | Native storage | Robust |
| App stores | No (until wrapped) | Yes (cloud builds or Xcode) | Yes | Yes |
| Learning curve | Lowest | Medium (RN concepts) | Low, on top of PWA | New language |

**Recommendation: a PWA for the MVP, with domain logic in plain,
framework-free TypeScript** (`src/domain/`: types, scheduler, search). Reasons:
the web companion is first-class in the brief, nothing native needs
installing, iteration is fastest, and you can open it on your phone today.
If app-store distribution or iOS storage limits become real problems, wrap
the same code with Capacitor; or, if native feel matters more, move the UI
to Expo and keep `src/domain/` unchanged. The domain layer is what makes the
choice reversible.

Supporting picks (all free, open source): Dexie (IndexedDB wrapper) for local
storage, WanaKana for romaji→kana input, Vitest for tests, browser
SpeechSynthesis for placeholder audio. Dictionary data: a small JMdict /
KANJIDIC2 subset (EDRDG, CC BY-SA 4.0; needs attribution and has share-alike
implications for the dictionary data, to confirm before distribution).

Known PWA caveats: iOS keeps data reliably only when installed to the home
screen; testing service workers on a phone over Wi-Fi needs HTTPS (a local
dev certificate plugin handles this).

## 5. First implementation step

**Domain core, no UI.** Create the project (Vite + React + TS + Vitest), then
implement in `src/domain/`: the types above, a simple transparent scheduler
behind the `Scheduler` interface (fixed growing intervals: 1d, 3d, 7d, 16d...;
"again" resets), and a `getDueReviews` function that builds the single queue.
Verify with unit tests (`npm test`): intervals grow, "again" resets, one item
saved from a lesson and also added to a deck produces one review row per
skill, not two.
