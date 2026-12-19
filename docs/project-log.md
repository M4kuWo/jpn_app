# Project log

Append-only history. One dated entry per real change or decision:
`## YYYY-MM-DD -- short title`, then what changed, why, and what was
verified. Never rewrite an old entry; correct it in a new one.

## 2026-10-13 -- Repo initialized with the lean context methodology

Started from an empty directory. Ran `git init`, copied the product brief
(from `~/Downloads/Japanese_Learning_App_Project_Brief.md`) to
`docs/product-brief.md`, and applied the lean-context-methodology skill.

**Step 0 (assumption check):** Claude Code 2.1.296 (methodology validated on
2.1.283-2.1.288). `check_assumptions.py` was INCONCLUSIVE (no transcripts
yet), so decisions rest on current Claude Code docs:
- A1 (CLAUDE.md fully injected each session): holds -> short CLAUDE.md +
  routing table.
- A2 (sub-agents get a stale startup copy): docs say sub-agents load
  CLAUDE.md from disk at spawn -> re-read rule **left out**.
- A3 (large outputs truncated): unverified -> `scripts/read_full.py` copied
  but **optional**; no large must-read-in-full files exist yet.
- A4 (transcripts parse): unverified -> measurement kit **left out**.
- A5 (no native lazy rules): no longer holds; `.claude/rules/*.md` with
  `paths:` frontmatter load on matching file access -> used for code-area
  rules (none yet); routing table kept for task kinds not tied to paths.
- A6 (instruction edits blocked): root CLAUDE.md is directly editable;
  `.claude/` writes are gated -> edit scripts **left out**.

**Created:** `CLAUDE.md` (universal rules from the brief + methodology
process rules + routing table), `docs/conventions/content.md` (seeded from
the brief's content/register/rights sections), `docs/TODO.md`,
`docs/TODO-completed.md`, this log, `scripts/read_full.py`.

**Why leave parts out:** they add per-task cost (CLAUDE.md size per
sub-agent; ~7-8% on full reads; ~0.5-0.7% of a weekly limit per measurement
agent) for problems the docs say are gone. Adding them later is a small
edit. The user asked for a reminder to re-test: TODO P2 "Re-evaluate the
methodology parts left out on 2026-10-13".

## 2026-10-13 -- Technical direction proposed (not yet approved)

Wrote `docs/technical-direction.md`: inventory (no Xcode/Android SDK on the
machine), first vertical slice ("Ordering at a café"), TypeScript data model
(one item, many contexts; review state per learner+item+skill; append-only
review log so the scheduler can later move to FSRS), architecture comparison
(PWA vs Expo vs Capacitor vs Flutter, recommending a PWA with a framework-free
`src/domain/` layer), and first step (domain core + simple scheduler + tests).
Vision recommendations were given in chat. Awaiting the user's decision.

## 2026-10-13 -- Technical direction approved: PWA first, native later

User approved `docs/technical-direction.md`. They use Android and want native
iOS + Android apps eventually, but accept web-first now with a later port.
Android Chrome supports installable PWAs and persistent storage well, so the
iOS storage caveat matters only once iPhone users are targeted. The user will
look for a fluent Japanese reviewer; until then content stays placeholder.

## 2026-10-13 -- Step 1: domain core built

Added the project setup (Vite 8.3.4, React 19.3, TypeScript 7.0.2, Vitest
5.0.4; versions pinned exactly) and a placeholder screen. `src/domain/`:
- `types.ts`: the data model from `docs/technical-direction.md`, plus
  `KanaChar` and `schedulerId` on `ReviewState` (records which scheduler owns
  the row so a later switch to FSRS can be detected and migrated).
- `scheduler.ts`: `Scheduler` interface and `ladderScheduler` (new = due now;
  good steps 1,3,7,16,35,75,150 days; easy skips a step; hard repeats;
  again = retry in 10 min and restart the ladder).
- `reviewQueue.ts`: `missingReviewStates` (one row per learner+item+skill,
  whatever adds the item), `getDueReviews` (single queue; decks are filters),
  `applyReview` (returns updated row + log entry; refuses a different
  scheduler's state).
Verified: `npm test` 10/10 passing, `npm run typecheck` clean,
`npm run build` succeeds.

## 2026-10-29 -- Step 2: local storage and JSON backup

Added `dexie` 4.4.6 and dev-only `fake-indexeddb` 6.2.5 (in-memory IndexedDB
for tests). The newest releases (4.4.7, 6.2.6) were under two weeks old, so
slightly older ones were pinned. `fsevents` (optional macOS watcher used by
Vite) wants an install script; left blocked, not needed.

- `src/storage/db.ts`: schema v1 for learners, savedItems, notes, decks,
  reviewStates (key learner+item+skill, index learner+due), reviewLogs
  (auto id); `requestPersistentStorage()`.
- `src/storage/learnerStore.ts`: `saveItem` (merges tags, keeps the first
  source context, adds missing review cards in the same transaction),
  `putNote`, `getNotesForItem`, `saveDeck`, `loadDueReviews`, `recordReview`.
- `src/storage/backup.ts`: `exportLearnerData`, `parseBackup` (format,
  version, required fields, every record belongs to the file's learner),
  `importLearnerData`, which **replaces** that learner's data atomically and
  leaves other learners alone. No merge yet; the UI must warn before import.
Verified: `npm test` 21/21, typecheck clean, build succeeds. A deliberate
break (import not clearing old data) made the import test fail as expected.

**Correction to the Step 1 entry:** it said versions were "pinned exactly",
but `package.json` used `^` ranges (only the lockfile was exact). All
versions in `package.json` are now exact.

## 2026-10-29 -- Step 3: dictionary search and entry screens

Added `wanakana` 5.3.1 (MIT; romaji/kana conversion).
- `src/domain/dictionarySearch.ts`: `searchDictionary` ranks exact > prefix /
  whole word > contains across spelling, kana, romaji and English.
  `matchKey` normalizes for matching only: katakana → hiragana, ー expanded to
  the preceding vowel, and o-row + う folded to お, so コーヒー, こーひー,
  koohii, kouhii and ko-hi- all match. (WanaKana alone gave こうひい for
  コーヒー but こおひい for koohii, and keeps ー in hiragana; the first tests
  failed on exactly this.)
- `src/content/placeholderDictionary.ts`: 10 café-slice words, all
  `reviewStatus: 'placeholder'`, written by Claude, NOT reviewed.
- `src/ui/`: search screen, entry screen (placeholder warning, senses,
  register chips, save with tags, separate "Your notes" panel labelled as
  personal, not dictionary facts), `appDb.ts` (single local learner until
  onboarding; `newId` fallback because crypto.randomUUID needs HTTPS and the
  phone dev URL is plain HTTP). Japanese text has lang="ja" so phones use
  Japanese glyph shapes. Light/dark styles. `npm run dev:phone` serves on
  the local network.
Verified: `npm test` 28/28, typecheck clean, build succeeds. In Chrome:
searched koohii and coffee, opened the entry, saved with two tags, added a
note; after a reload the note, saved item and its two review cards were still
in IndexedDB. Test database deleted afterwards. Not yet tested on a phone.

## 2026-10-30 -- Step 4: review and backup screens

- Tabs: Dictionary / Review (n due) / Backup.
- `src/ui/ReviewScreen.tsx`: loads due cards, capped at the learner's
  `dailyReviewTarget` so a backlog never appears as one wall; "Check again"
  afterwards. Prompts per skill: meaning (word + reading), reading (word only),
  listening (auto-plays, Play / Slower), production (meaning → Japanese).
  Reveal, then Again / Hard / Good / Easy, each showing its next interval.
  Desktop keys: Space/Enter reveal, 1-4 grade.
- `src/ui/speech.ts`: device text-to-speech, prefers an on-device Japanese
  voice, speaks the kana reading (TTS can misread kanji), always labelled
  "Synthetic voice · unreviewed"; warns with Android install steps if no
  Japanese voice exists.
- `src/ui/BackupScreen.tsx`: device summary; export downloads
  `jpn-app-backup-YYYY-MM-DD.json`; import parses first, shows file vs device
  summaries and a replace warning, imports only on an explicit button press
  (no browser dialogs). Rejects backups for another learner id.
- `src/ui/format.ts`: interval, backup-summary and file-name helpers.
- Fix found in browser testing: saving a word didn't refresh the Review
  count until a tab change; the entry screen now triggers a refresh.
Verified: `npm test` 32/32, typecheck clean, build succeeds. In Chrome: saved
水, reviewed its listening card (Space, then key 3) and meaning card
(Again), saw "Session done"; Chrome has Japanese voices. Import of a
generated test backup showed preview + warning and replaced the data; a bad
file showed "Invalid backup: this is not a backup from this app". Export was
not clicked in the browser (it downloads into the user's Downloads folder);
it is covered by the storage tests. Test database deleted afterwards.
Known quirk: for a brand-new card "Hard" and "Good" both give 1 day.

## 2026-11-05 -- Split into tools and lessons tracks; content kinds

**Decision (user):** separate the app's general tools (dictionary, kana,
kanji, flashcards/decks, drills) from the lessons. Tools are built from
rules, open data and the learner's own content and don't wait for a fluent
reviewer; lessons stay paused until one is found. The user wants the useful
features of Anki and of the Kana and Benkyō apps (App to Learn Pte. Ltd.),
a pleasant UI, free switching between tools, pen support on iPad, decks Claude
makes on request (e.g. Pokémon), and **smart multiple-choice distractors** that
are similar in meaning, form, sound or shape so the answer can't be guessed
by elimination. Claude added: reading helper, conjugation and number/counter
drills, romaji-to-kana typing. The user also suggested collecting exercises
from Genki / Japanese for Busy People; declined as copying (attribution isn't
permission); open-licence sources go on the list instead.

**Docs:** new `docs/tools-track.md` (requirements, App Store feature inventory,
question types, distractor design, pen, data sources, build order T1-T5);
TODO restructured into tools (P0/P1) and lessons (P3, paused); dated decision
note at the top of `docs/product-brief.md`.

**Convention change (review gate):** drafted "content kinds" for
`docs/conventions/content.md` plus CLAUDE.md routing/guardrail edits, then had
an independent reviewer (fresh sub-agent) look for flaws. It found 11 issues;
the main three, re-verified: JMdict tags (`male`/`fem`/`vulg`) would have
bypassed the reviewed-register rule; storing the kind in `ContentMeta.source`
can't work with current types (and `EntryScreen` would label every JMdict
entry "not yet checked by a fluent speaker"); Claude-made decks could carry
unlabelled AI-written fields. Applied: five kinds stored in an `origin`
field; JMdict tags shown separately with qualifying wording; cited references
mandatory for rule irregulars; AI content never kind 1/2/5; derived content
takes the lowest-trust kind; overrides are kind 4; TTS is labelled runtime
rendering; JLPT source/scale; binding quiz rules (no second correct answer,
"why wrong" from data facts only) moved into content.md; new path-scoped rule
`.claude/rules/content-model.md` for `src/domain/types.ts` and `src/content/**`;
planning route now also reads `docs/tools-track.md`. Code changes the review
implies are queued under T2/T3 in the TODO. Licence versions in
`docs/tools-track.md` are marked "believed"; confirm before shipping data.

## 2026-11-05 -- Custom exercise groups; style mock-up

User proposal, accepted: custom exercise groups any learner can create,
private and never distributed (kind 3), like personal decks. Claude can make
original AI-written exercises on a book's topic, or convert exercises the user
pastes from their own copy, but won't reproduce commercial book exercises
from memory or the web. Recorded in `docs/tools-track.md`; no convention
change needed (kind 3 already covers it).

Made a design-canvas mock-up of the kana quiz in three styles (A calm,
B washi paper, C playful), each showing look-alike distractors (シ ツ ソ ン)
after a wrong answer: https://claude.ai/artifact/7tvNWGGcxRGXJs1or8Huux.
Awaiting the user's pick. A first draft of C had a "why wrong" line about
stroke direction written by Claude; removed under the quiz content rule.

## 2026-11-05 -- Visual direction chosen: playful, dark mode, textbook kana

User picked style C (playful) with two caveats: it needs a dark mode, and the
rounded Japanese font loses the nuance of kana strokes that early learners
need. Agreed: switched learning characters to Klee One (textbook/handwriting
style); kept Nunito for UI. User also asked what the yellow and blue tiles
meant: nothing, which was a flaw; unanswered options are now neutral and only
correct/wrong are coloured, with icons. Added C2 light, C2 dark and a
three-typeface comparison to the canvas. The user's browser showed the canvas
empty while it rendered in Claude's Chrome tab after ~10-15 s; not resolved,
screenshots shared instead. Recorded in `docs/tools-track.md` "Visual design".

## 2026-11-06 -- T1a: design system, font setting, kana chart

User asked for a font setting with several distinct options. Built:
- **Design tokens** (`src/styles.css`): playful palette, light and dark;
  dark follows the system unless Settings picks Light/Dark (`data-theme` on
  <html>). Correct/wrong colours are tokens, never decoration.
- **Fonts** (`src/ui/fonts.ts`), self-hosted via Fontsource (all OFL, pinned,
  >2 weeks old): Nunito for UI; learning font chosen in Settings from
  Textbook (Klee One, default), Print sans (Noto Sans JP), Print serif (Noto
  Serif JP), Rounded (M PLUS Rounded 1c), Handwritten (Yomogi). Elements
  showing characters being learned use class `learn`. Ordinary Japanese UI
  text uses the device's own Japanese font. First build put every font's
  @font-face CSS in the bundle: 255 kB gzipped CSS. Now only Nunito + Klee
  One load at startup (48 kB); the others load when selected or when
  Settings previews them. Each font is used at its one loaded weight.
- **Learner settings**: `display.theme` and `display.learnFont` (optional,
  so older profiles and backups stay valid).
- **Kana data** (`src/domain/kana.ts`, content kind 1): 46 basic, 25
  dakuten/handakuten, 33 combinations; katakana derived by Unicode offset;
  display romaji = modified Hepburn; typed answers also accept Kunrei-shiki
  and Nihon-shiki spellings. Tests check every kana's katakana and romaji
  against WanaKana. Added `ContentOrigin` type; kana carry `origin: 'rule'`.
  Look-alike groups were deliberately left for T1b: they need a source.
- **Screens**: bottom nav (Kana, Dictionary, Review, Settings); kana chart
  (hiragana/katakana, romaji toggle, tap to hear); Settings (theme, font
  previews, backup moved here). Screens now scroll to top when opened.
Verified: `npm test` 46/46, typecheck clean, build succeeds. In Chrome: dark
(system) and light themes, katakana chart, all five font previews, choosing a
font persists across reload, dictionary restyled. Fixed during the check:
section title with standalone ゛/゜ rendered as specks; Settings opened
scrolled down; bottom bar stretched full width on desktop. Test database
deleted afterwards. Not yet tried on a phone.

## 2026-11-06 -- Correction to the T1a entry

The T1a entry says `npm test` 46/46; the actual result was 39/39 (7 new kana
tests on top of 32). Nothing else in that entry changes.

## 2026-11-20 -- T1b: kana quizzes

User said go ahead with T1b. Built in four slices:
- **Look-alike data** (`scripts/kana-lookalikes.ts` →
  `src/content/kanaLookalikes.ts`): each basic kana's KanjiVG strokes are
  drawn on a 64×64 grid, blurred, and compared by cosine similarity; top 6
  per kana kept. Source KanjiVG r20260714 (© Ulrich Apel, CC BY-SA 3.0,
  read from the file header; sha256 recorded in the generated file); the
  derived file is CC BY-SA 3.0 too and credited in the quiz and stats
  screens. Without hand-tuning it finds シ/ツ, ソ/ン, ぬ/め, ね/れ/わ, は/ほ, き/さ,
  る/ろ, ク/タ, ス/ヌ, コ/ロ, エ/ニ; tests pin a few. Misses い/り (same strokes,
  different position). Threshold 0.72 chosen by eye (ン/ソ = 0.74; kana
  with no real look-alike top out ~0.6). Only the 46 basic shapes are
  compared; dakuten (が↔か, ば↔ぱ) and combinations (きゃ↔きゅ) are rules.
- **Engine** (`src/domain/kanaQuiz.ts`): distractors mix shape, sound (same
  row or vowel) and random; stronger items get closer look-alikes. "No
  second correct answer" (content.md): じ/ぢ, ず/づ, お/を never share a
  question where both would be right; "ji"/"zu" prompts and listening only
  ask the first kana in chart order (ぢ, づ, を are asked kana→romaji and
  typed only). An exhaustive test checks every kana, type and several
  seeds. Weak focus weights by recent accuracy (last 10, smoothed).
- **Storage**: `kanaQuizAttempts` table (Dexie v2, adds a table only;
  upgrade from v1 tested). Practice history, not scheduling, so kana are
  not a second review queue; whether they join the review queue is an open
  follow-up. Backup format v2 includes the history; v1 files still import.
  Delete control on the Stats screen.
- **UI**: Kana tab now Chart / Quiz / Stats. Right answers advance after
  0.7 s; wrong ones show what was picked using data facts only; typed
  answers can be marked as a typo (stored with `overridden`).
Verified: `npm test` 76/76, typecheck and build clean. In Chrome (dark
theme): setup, all four types, wrong/right feedback, auto-advance,
keyboard 1-4/Enter, typo override, end early → results, stats detail with
a recorded confusion, practise weak kana, delete history; no console
errors. Fixed during the check: "Weakest" listed every practised kana;
detail panel opened off-screen; Stats opened on the wrong script; small
kana in feedback; small selections now fall back to look-alikes outside
the selection before random kana. Test database deleted afterwards. Not
tried: light theme, a phone, hearing the audio (can't listen from here).

## 2026-11-21 -- T2a/T2b: content model and JMdict dictionary

User said commit T1b and move to the next task; T1b committed on a new
branch `tools-track` (63c41b6; branch because work shouldn't be committed
straight to `main`). Next task chosen from the build order in
`docs/tools-track.md`: T2, real dictionary data, split into T2a-T2d.

**Licence check (EDRDG licence page, read 2026-11-20):** JMdict, KANJIDIC2
and KRADFILE are CC BY-SA 4.0, derived files included. Conditions that
shape the build: credit on a Sources screen *and* on each web dictionary
screen; a regular update procedure (web servers at least monthly; failing
to update violates the licence); KANJIDIC2 fields owned by third parties
(SKIP, Pinyin, Four Corner, Morohashi, descriptors, Korean, De Roo) are
excluded.

**T2a, content model** (from the 2026-11-05 review): `ContentMeta` now
needs an `origin`. Open data and third-party content must carry licence,
source version and URL, and their type can't hold a review status at all,
so "reviewed by us" can't be expressed for them. `contentLabel()` gives one
badge text per kind (JMdict: "From JMdict (CC BY-SA 4.0), shown as
published"). Source tags have their own `sourceTags` field, shown in a
separate "Dictionary tags (JMdict)" area, never mapped into `register`;
JMdict `male`/`fem` get the fixed wording "JMdict tags this as ... speech;
actual usage varies".

**T2b, JMdict:**
- `npm run dict:build` downloads JMdict_e (or takes a local file) and
  writes `public/dict/` (git-ignored, because it is rebuilt and kept up to
  date rather than versioned): 219,176 entries in 22 chunks, common words
  (22,662) first; 47 MB raw / 12 MB gzipped. Parser in
  `src/domain/jmdictParse.ts`: tag texts come from the file's own DTD;
  pos inheritance, reading restrictions, "no kanji" readings, sense
  restrictions, notes and cross-references kept as published; "lit."/"fig."
  glosses get a prefix. Tested against five real entries copied into
  `src/domain/fixtures/jmdict-sample.xml` with credit.
- Added devDependency `tsx` 4.23.15 (MIT): Node's own TypeScript runner
  can't resolve the app's extensionless imports. esbuild's install script
  was left unapproved; not needed.
- The app imports the chunks into a separate IndexedDB database
  (`jpn-app-dictionary`, app content, never in backups), one transaction
  per chunk, so an interrupted import resumes; a new JMdict version
  replaces the old one. Search works during import. Multi-entry indexes on
  kana keys (same `matchKey` as the search box, computed at build time) and
  English words (computed at import; filler words like "the", "of" left out,
  which saved 10 MB of download).
- Search ranking, found in the browser check: "water" first listed 水分 above
  水, and "waters"/"watercraft" as high as "water". Now: exact (ignoring
  bracketed notes) > whole word > start of a word > anywhere > only in a
  bracketed note; later meanings rank lower; then JMdict frequency band.
- Entry screen shows readings that apply only to some writings, "not a
  reading of the kanji", writing/reading notes, sense restrictions, JMdict
  tags and notes; credit footer on search and entry screens. Settings →
  Sources lists JMdict (version, entry count, licence links), KanjiVG,
  fonts, WanaKana and TTS, with "Free up space" to remove the dictionary
  copy. Placeholder entries saved earlier still resolve by id. Review cards
  whose entry isn't on the device wait, with a message saying why.
Verified: `npm test` 101/101, typecheck clean. In Chrome: first import
(~15 s on this computer), searches for water/taberu/あら during and after
import, entry with the qualified `fem` tag, save → two review cards,
answer side label, Sources panel, remove dictionary → review explains the
waiting cards; no console errors. Test databases deleted afterwards. Not
tried: phone (import time and storage there), light theme.

## 2026-11-21 -- T2c/T2d: kanji from KANJIDIC2; T2 closed

- **KANJIDIC2** (2026-11-20, database 2026-324; 13,108 kanji, 0.36 MB
  gzipped) added to `npm run dict:build` (which now builds both sources,
  from downloads or a local folder). Parser in `src/domain/kanjidic.ts`
  reads only: readings (on, kun, nanori), English meanings, accepted
  stroke count (the DTD says later counts are "common miscounts"), grade,
  frequency, former JLPT level, classical radical. Not read: fields the
  licence (section 8) leaves with other owners, and the Vietnamese readings
  credited to a contributor. Test fixture (水, 食, 飴) has those fields
  removed. The first auto-picked "rare kanji" for the fixture had a reading
  that is a slur, so a neutral one was chosen.
- Labels quote the DTD: grade codes (Kyōiku 1-6, Jōyō 8, Jinmeiyō 9/10);
  frequency is a newspaper rank of 2,500; JLPT is "Former JLPT level N (old
  4-level scale used until 2010; 4 = easiest). There are no official kanji
  lists for today's N5-N1 levels." Kun readings are shown as published,
  with the okurigana after "." in a lighter colour and a legend.
- Kanji page (readings, school list, frequency, JLPT, name readings, words
  with the kanji, most common first); "Kanji in this word" on word pages;
  kanji cards above search results when the query contains kanji; back
  button follows the path taken (word → kanji → word). Credit footer
  names KANJIDIC2 where kanji data is shown; Sources lists it, including
  what's left out.
- Dictionary database version 2 adds a `kanji` table and a "kanji in the
  writing" index; an `importFormat` number makes older device copies
  re-import automatically (tested).
- **KRADFILE deferred** (decision): its own header says that where an
  element isn't in JIS X 0208, "a kanji which contains the element is used
  instead" (休 : 化 木, where 化 stands for 亻). EDRDG publishes no mapping,
  and showing 化 as part of 休 would teach something false. It goes with
  radical search (P2 item).
- **T2d**: the kanji JLPT label above. Vocabulary JLPT levels deferred: no
  official lists since 2010; a community list only after a licence check.
- Fixed during the browser check: search results didn't refresh when the
  kanji file finished importing; search now re-runs whenever the stored
  dictionary changes.
Verified: `npm test` 115/115, typecheck and build clean. In Chrome at phone
width: fresh import with the new format (slower than before, about 30 s
on this computer, likely from the extra index), search 水 and 食べる with
kanji cards, kanji page 食, word 食事 with its kanji tiles. Not verified:
the full back-button path and the Sources KANJIDIC2 text, because the
Chrome extension disconnected; the dictionary test data on that dev port
was not cleared for the same reason.

## 2026-11-21 -- T3a: decks and the learner's own cards

User said commit T2 (1509604 on `tools-track`) and move to the next task:
T3, decks and flashcards, split into T3a-T3e (own cards and decks;
question types; CSV/Anki import; FSRS; home screen and stats).

- **Model:** `LearnerCard` is its own type (`origin: 'learner'`, never a
  `VocabEntry`), with Anki-style fields. Each deck may carry a `layout`:
  named fields, which side shows them, and roles (japanese / reading /
  meaning) so quizzes know what to ask. Cards keep per-field `sources`
  (copied from a named source, AI-written, imported); a deck can carry
  `madeOnRequest`, labelled "Made by Claude on request; check against the
  source" (content.md, kind 3). A card belongs to one home deck, whose
  layout names its fields; other decks may list it too.
- **One queue kept:** decks only list item ids. Adding to a deck gives
  each item a review card per deck skill unless it has one; a word in two
  decks is one item. Removing from a deck keeps history. Deleting a card
  removes everything stored about it (deletion control). Deleting a deck
  deletes its own cards; its dictionary words keep being reviewed unless
  the learner ticks "also stop reviewing", which still keeps saved words
  and words in other decks.
- **Storage:** Dexie v3 adds `learnerCards`; backup format v3 includes
  them (v1/v2 still import). Field names can't be renamed while a deck has
  cards of its own (renaming would orphan values); adding fields and
  changing sides and roles is allowed.
- **Review:** dictionary words and cards become one "study item" view.
  Each skill asks its own way when the item has the fields (reading:
  kanji → reading; production: meaning → Japanese; listening: audio),
  otherwise it falls back to the card's front. TTS only reads kana: a
  card with kanji and no reading gets no audio (TTS may misread kanji).
  Found in the browser check: production prompts for dictionary words
  listed every sense (水 included two sumo senses); prompts now use the
  first sense, and the answer still shows all of them. Answers no longer
  repeat what the prompt showed.
- **UI:** the Review tab became **Study** (review everything due + deck
  list + create deck). Deck page: study the deck (filtered queue), skills,
  items (open words, edit/delete own cards, remove words), add own card,
  card-field editor, delete with confirmation. Word pages have "Add to
  deck". Back button follows the path across decks, words and kanji.
Verified: `npm test` 133/133, typecheck clean. In Chrome at phone width:
T2's back path (search → word → kanji → word → search), create deck, add
two own cards, add 水 from its word page, study the deck (meaning and
production prompts for cards and a dictionary word), card-field editor
locking, delete deck with "stop reviewing"; no console errors.

## 2026-11-21 -- T3b: answer modes for decks

- Each deck has an answer mode: flip (default), multiple choice, typed, or
  automatic (choice while an item is new or just failed, typing once
  remembered; reads the ladder scheduler's step, to revisit with FSRS in
  T3d). Cards that can't be asked a skill's own way (e.g. no reading)
  fall back to flip.
- **Grading** (tools-track): wrong → Again, right → Good, right but slow
  (choice > 8 s, typed > 15 s) → Hard. The suggested grade and next
  interval are shown on the Next button; "Grade it myself" opens the four
  buttons; a wrong typed answer can be counted as a typo.
- **Typed answers:** English meanings accept any listed meaning, ignoring
  case, punctuation, bracketed notes and a leading "to/a/the". Japanese
  answers: romaji becomes kana while typing (WanaKana `toKana`, IME mode
  so a final "n" waits); any kana spelling of the reading counts, as does
  the exact writing typed with an IME.
- **Multiple choice** (`src/domain/answers.ts`): candidates for different
  reasons (same deck = topic; common words sharing a kanji = shape; common
  words with the same first two kana and similar length = sound), picked
  round-robin across reasons, same broad part of speech first. Content
  rules enforced and tested: no option shares a meaning with the answer;
  no homophones in reading, production or listening questions; options
  are all different. A wrong pick is explained with the picked item's own
  data ("You picked 食べ物 · たべもの · food"). If there aren't 3 safe
  options, the card is asked another way.
- Found by tests: "same part of speech" compared JMdict's fine-grained
  texts ("Ichidan verb" ≠ "Godan verb with 'mu' ending"), so verbs never
  matched; now compares broad classes (noun checked first because "noun
  or participle which takes the aux. verb suru" contains "verb").
- Found in the browser: a deck session showed every skill of its words,
  including skills that belong to other decks; deck sessions and due
  counts now filter by the deck's skills too. On a phone, the result and
  Next button landed below the fold; they now scroll into view (instant,
  because a smooth scroll was cut short by the re-render).
Verified: `npm test` 153/153, typecheck clean. In Chrome at phone width:
deck of 5 JMdict words; multiple choice for 食べる (options: 飲む from the
deck, two words sharing 食), wrong pick feedback; typed meaning "Eat"
accepted; production typed "sakana" shown as さかな and marked wrong for
お茶, "ocha" accepted; no console errors.

## 2026-11-21 -- T3c: importing decks (Anki .apkg, CSV) and CSV export

- **Dependencies added** (all MIT, free, versions at least two weeks old):
  `fflate` 0.8.3 (zip), `sql.js` 1.15.2 (SQLite as WebAssembly, ~1 MB,
  loaded only when an Anki file is opened), `fzstd` 0.1.1 (zstd), dev
  `@types/sql.js` 1.4.11. npm's install scripts left unapproved.
- **Anki** (`src/domain/anki.ts`): reads `collection.anki21b` (zstd, Anki
  2.1.50+, preferred because newer exports also hold a dummy anki2),
  `collection.anki21` or `collection.anki2`; note types from the newer
  `notetypes`/`fields` tables or the older `col.models` JSON. Fields are
  HTML → text (line breaks kept, sound references dropped, "漢字[かんじ]"
  kept as written). One deck per note type; field roles guessed from names
  (Expression/Reading/Meaning, Front/Back, …), changeable afterwards. Not
  imported, and said so: media files, review history, card templates.
- **CSV / TSV** (`src/domain/csv.ts`): RFC 4180 parser (quotes, commas and
  line breaks inside quotes), tab/semicolon detection, BOM and Anki
  "#separator" lines handled; optional header row. Export of a deck's own
  cards as CSV.
- **One item per word on import** (guardrail): a row whose Japanese (and
  reading, if any; furigana notation understood) matches exactly one
  JMdict entry joins the deck as that dictionary item, and its other
  fields become the learner's note on it ("Imported from Anki: x.apkg.
  Meaning: …"). Ambiguous or unmatched rows become own cards. Duplicates
  in the file or deck are skipped. Option on by default, needs the
  dictionary on the device.
- Found by a test: when a word appeared twice in a file, the note from the
  first row was lost (a Map keeps the last value); now the first row wins.
Verified: `npm test` 169/169, typecheck clean, build clean. In Chrome:
imported a generated zstd .apkg (食べる with furigana and 猫 linked to the
dictionary, イーブイ an own card, note kept on 食べる, Anki field names as the
deck layout) and a CSV (all 3 rows linked: JMdict does contain ピカチュウ,
"Pikachu (Pokémon)"); no console errors. CSV export not clicked in the
browser (it would save a file to the user's downloads); covered by a
round-trip test.

## 2026-11-21 -- T3d: FSRS scheduling option

- Added `ts-fsrs` 6.0.0 (MIT; its dependency `@open-spaced-repetition/srs-kit`
  1.0.0 is BSD-3-Clause, published 2026-10-28). Uses the library's new
  `DefaultScheduler` API (FSRS-7 default); the older `fsrs()` API still
  works but is deprecated in v6. Probing found two things the wrapper
  handles: the card field is `dueAt` (not `due`), and stored cards must be
  turned back into Date objects ("Expected valid Date fields"), so
  FSRS data is stored with ISO strings and converted before each review.
- **Switching keeps your history:** `rescheduleFromHistory` replays every
  card's logged answers through the chosen scheduler (the review log is
  append-only for this); cards never answered keep their due date. Runs
  when switching in Settings, at startup, and after restoring a backup, so
  a card made by another scheduler can never break a review.
- Settings → Scheduling: "Simple steps" (fixed ladder) or "FSRS
  (adaptive)", with a plain description; the learner setting is optional
  (`scheduling`), so older profiles and backups stay valid.
- "Automatic" answer mode reads FSRS data too (typing once a card is in
  FSRS's review state).
- Sources panel now credits all runtime libraries and their licences.
Verified: `npm test` 176/176, typecheck clean. In Chrome: switching to FSRS
rescheduled 15 cards (grade buttons went from 10 min / 1 d / 1 d / 3 d to
1 min / 14 h / 5 d / 54 d) and back again; no console errors.

## 2026-11-21 -- T3e: Home screen and progress stats; T3 closed

- **Home** is the new first tab and start screen: what's due with "Review
  now", tiles for every tool (kana chart, kana quiz, dictionary, decks; any
  order, per tools-track), the three decks with most due, and overall
  progress. Bottom bar now has five tabs (Home, Kana, Dictionary, Study,
  Settings); fits at phone width.
- **Stats** (`src/domain/stats.ts`), scheduler-independent (interval =
  next due − last answer): cards new / learning / mature (21+ days, Anki's
  definition), recall over 30 days (answers not "Again" on cards seen
  before; "–" rather than 0% when there are none), 12-week heatmap of
  answers per local calendar day, and a 7-day due forecast. No streaks:
  the brief treats them as diagnostics, not learning outcomes. Shown on
  Home and per deck (filtered by the deck's items and skills). The heatmap
  has a text summary and a label per day, so colour never carries meaning
  alone.
Verified: `npm test` 183/183, typecheck clean. In Chrome at phone width:
Home in dark and (first time checked at all) light theme, stats panel,
Kana-quiz tile opens the quiz; no console errors. Test databases deleted
afterwards. T3 closed; leftovers in "Deck follow-ups" (P2).

## 2026-11-21 -- T4: reading helper (word splitting, lookup, sentences, coverage); T4 closed

- **Analyser: Lindera instead of kuromoji.js** (user asked to check for
  something newer). kuromoji.js 0.1.2 was last released in 2017; its forks
  (@sglkc 2023, @patdx 2024) are small maintenance forks. Lindera (Rust,
  MIT, `lindera-wasm` 6.2.0, released 2026-09-26) is actively developed,
  ships WebAssembly (~1.8 MB) and loads its dictionary at runtime. Same
  IPADIC data as kuromoji, smaller download: 10.4 MB gzipped (47.5 MB
  unpacked) vs ~18 MB. UniDic (46 MB zip) and IPADIC-NEologd (141 MB)
  were too big for a phone download.
- **Licence**: IPADIC (mecab-ipadic-2.7.0-20070801, © NAIST, entries from
  ICOT Free Software) may be redistributed, modified or not, provided its
  "NO WARRANTY" section always comes with it. Read from the release zip's
  NOTICE.txt. It's copied next to the served files and committed as
  `src/content/ipadic-NOTICE.txt`, shown in full in Settings → Sources.
  The build script stops if a new release's notice differs from that copy.
- **Build**: `npm run tokenizer:build` (or `npm run data:build` for
  dictionary + tokenizer) downloads the pinned release, checks its SHA-256,
  and writes gzipped files to `public/tokenizer/` (git-ignored, named
  `*.gz.bin` so no server adds its own Content-Encoding).
- **On the device**: the learner presses "Download (10.4 MB)" once
  (explicit, because of mobile data); files go into the dictionary
  database gzipped, downloaded file by file with resume and size checks;
  unpacked with the browser's DecompressionStream (fflate as fallback).
  Removable on its own in Sources (removing JMdict no longer clears it).
  Loads in under a second, and splitting a sentence takes a few ms.
- **Words** (`src/domain/morphology.ts`, `reading.ts`): conjugation stays
  with its word (飲みたくない → 飲む; 勉強していました → 勉強する, looked up
  as 勉強する then 勉強); nouns are joined only when JMdict lists the joined
  spelling (携帯 + 電話 → 携帯電話). Entries are ranked by spelling + the
  analyser's reading + part of speech, most common first (人 read にん →
  にん entry first; homographs offered in a list). Potential verbs, which
  IPADIC lists as their own verbs (会える), fall back to the plain verb by
  the regular godan rule (e-row + る → u-row), used only when nothing else
  is found and said so in the panel.
- **Found on real JMdict data** (scratch run over a test paragraph, before
  the UI): particles got nouns (は → 葉 "leaf", が → 絵); fixed by the part-of-speech
  ranking. That ranking then failed for から, because one JMdict part-of-speech
  text ("nouns which may take the genitive case particle 'no'") contains
  "particle". The patterns are now anchored to the start of the text.
  Nominalising の/ん are grammar words that map to the particle entry. In Chrome:
  Chrome spread 来週's kanji apart to match its furigana width (`ruby-align:
  center`), and 。 started a line because each word is its own button
  (closing punctuation now stays with the word before it).
- **Learner data (kind 3, `origin: 'learner'`)**: pasted texts
  (`readingTexts`), sentences attached to the ONE item for a word
  (`itemContexts`; saving again only adds a sentence; same sentence never
  twice), and "I know this" marks (`knownWords`, no review cards). DB v4,
  backup format v4 (v1-v3 files still import). Deleting a text keeps the
  saved sentences.
- **UI**: Home tile "Reading helper"; text → paragraphs of tappable words;
  solid / dashed / dotted underlines for new / learning / not in the
  dictionary, plus a legend and status chip (so colour never carries the
  meaning alone); furigana off / words not known / all, over the kanji only;
  coverage (known = meaning or reading card 21+ days out, or marked known;
  particles and punctuation not counted; running and unique counts). The
  word panel labels splits, dictionary forms and readings as automatic
  (content.md, derived content). Sentences show on the word's page
  (removable) and on the back of its review cards.
- **Known limits**: IPADIC's single reading per token can be wrong (一人
  came out as いちにん; 日本 as にっぽん); labelled automatic. ん after a verb
  finds the interjection "yes". Analysis runs on the main thread (fine for
  the 20,000-character limit).
- Tests: token fixture is real Lindera output
  (`scripts/capture-token-fixture.mjs`); `morphology.test.ts` re-runs the
  real analyser when `public/tokenizer/` exists and checks the fixture
  still matches.
Verified: `npm test` 217/217, typecheck clean, build clean (Lindera and its
wasm are a separate on-demand chunk). In Chrome (dev server, separate port,
data deleted afterwards): setup download, a two-paragraph text, saving 会う
via 会えなかった with its sentence (status → learning), "I know this" (coverage
5%), particle lookup, full entry with "Your sentences" and Back to the
text, the sentence on the review card's back, Sources with the full
notice; 375 px width in light and dark with no sideways scroll; no
console errors. Not tried on a real phone yet (P0 item).

## 2026-11-21 -- T5: stroke order, pen writing practice, conjugation/number/counter drills; T5 closed

- **Stroke data**: `npm run strokes:build` (part of `npm run data:build`)
  turns KanjiVG r20260714 (same pinned SHA-256 as the kana look-alikes;
  © Ulrich Apel, CC BY-SA 3.0) into 94 files of ~100 KB in
  `public/strokes/` (git-ignored; 6,703 kana and kanji, 6.6 MB). The app
  fetches a file when a character is first shown and keeps it in the
  dictionary database (works offline afterwards; a new release replaces
  kept files). The SVG path sampler moved from the look-alike script to
  `src/domain/strokes.ts`. Rerunning that script gave identical output.
- **Stroke order** (`StrokeOrder.tsx`): animated strokes with numbers,
  "Next stroke" stepping; no animation when the system asks for reduced
  motion. Shown on every kanji page with "Practise writing".
- **Writing practice** (Home → Writing; `WritingPad.tsx`): Pointer Events
  on an SVG; palm rejection (once a pen touches the pad, touches are
  ignored); one pointer at a time; `touch-action: none`; coalesced events
  for fast pen strokes. Modes: trace, guided (stroke shown after 2 misses),
  from memory (only meaning/readings, or the romaji for kana). Each stroke
  is checked right away for shape, direction, position and order ("That
  looks like stroke 2. Stroke 1 comes first."). Character sets: hiragana,
  katakana, kanji in saved words, or typed.
- **Checking method**: the first version compared points one-to-one and
  failed on wobbly drawings, because extra length shifts every later
  point. It was replaced with the approach of common checkers (Hanzi
  Writer's matcher): the mean distance from the drawn line to the expected
  curve and back (so half a stroke fails), the local direction, and the
  start and end points. Dots (KanjiVG strokes under 20 units; 犬's dot is
  15) are judged by position. Tests use real KanjiVG strokes with simulated
  wobble, shifts, reversal and wrong order.
- **Drills** (Home → Drills; practice only, no scheduling, so no second
  queue). Typed answers; romaji turns into kana.
  - Conjugation (`conjugation.ts`): verb/adjective class from JMdict's
    part-of-speech texts (ichidan, godan, 行く, 問う-type, -aru honorifics,
    ある, 来る, する incl. する nouns, i-adjectives, いい/良い); forms polite,
    negative, past, past negative, て, potential, volitional, passive,
    causative, adverb. Words: your saved words and decks, or a starter
    list of common words found in JMdict.
  - Numbers 0 to 99,999,999 and counters つ, 人, 時, 月, 日 (dates), 分, 歳
    (`numbers.ts`).
- **Sources for irregular forms** (content.md: never from memory). English
  Wikipedia (CC BY-SA 4.0), read by a sub-agent that had to say which
  sections it read word for word. Its first pass relied on page summaries
  that were wrong (they claimed tables were missing). Only verbatim-read
  facts were used. Gaps are left out and said so in code and UI:
  - ある's negative: the source only says あらない is "very rarely used";
    it doesn't state ない, so ある's negatives aren't drilled.
  - 問う/請う: the sources disagree (とうて vs also とって), so both are
    accepted.
  - な-adjectives: copula forms not confirmed.
  - 7人 (source lists only しちにん), and 分 for 7 and 9.
  - 本, 匹, 杯, 個, 枚, 冊, 回: no numbered table; the sound-change table
    is garbled.
  - じっぷん/じゅっぷん both accepted via the source's general じゅっ/じっ
    rule.
- **Found in Chrome**: Chrome had paused painting (the test page was hidden),
  so a screenshot showed an old frame. Checking the computed styles showed
  the hint animation had finished. The hint colour changed from green to
  the accent colour so it isn't mistaken for "correct".
Verified: `npm test` 246/246, typecheck clean, build clean. In Chrome at
375 px (separate port, data deleted afterwards): writing 十 and 口 with
simulated pen strokes (wrong order, backwards, palm touch ignored, shifted
stroke accepted, hint after 2 misses, stroke-order animation),
conjugation (見る past: typed "mita" → みた ✓), counters and numbers; no
console errors. Not tried with a real pen or phone yet (P0 item).

## 2026-11-28 -- Design system finished: motion and empty states

User said commit T5 and go ahead with the next step (TODO P1 "Design
system, continued": motion, empty states). Built:
- **Motion** (`src/styles.css`, "Motion"): tokens `--ease-out`,
  `--duration-quick` (120 ms), `--duration` (220 ms). Each screen fades up
  6 px when opened (App wraps screens in a `.screen` div keyed by screen and
  item id); review answers, feedback panels and empty states rise in;
  correct answers (options, typed inputs, feedback) get a small pop, wrong
  ones a short sideways nudge. Motion never carries meaning on its own:
  colour + icon + text stay as before. The active tab glyph lifts slightly.
- **Reduced motion**: one rule set makes every animation and transition jump
  to its end state, with delays removed (stroke order shows all strokes at
  once, as before). It applies with the device's reduce-motion setting or a
  new Settings → Motion choice ("Follow device" / "Reduced"), stored as the
  optional `display.motion` so older profiles and backups stay valid. It
  replaces the two separate reduced-motion blocks from T1a and T5.
- **Empty states** (`src/ui/EmptyState.tsx`): one component (large
  character in a round badge, title, a line on what fills the space, up to
  two actions; a green ✓ variant for a finished session). Used for: Home on
  first run ("Welcome" with "Start with kana" / "Search the dictionary";
  the zero-filled progress panel is hidden until there is something to show),
  review "Nothing due" / "Session done", Study with no decks, an empty deck,
  dictionary before typing and with no matches (no longer shown when the
  query matched kanji), and drills with every option unticked. The badge
  characters reuse the tab and tool glyphs (学, 辞, 練), plus 始 and 休;
  they're decoration, hidden from screen readers.
Verified: `npm test` 246/246, typecheck and build clean. In Chrome (fresh
test database, dark theme): welcome on Home, no-decks, dictionary empty and
no-match states, drills with nothing ticked, a 2-card review ending in
"Session done"; Settings → Reduced sets `data-motion` and animation
durations drop to ~0; no console errors. Test databases deleted afterwards.
Noticed, not changed: while the dictionary is importing, the search keeps
restarting on every progress update, so results (and "No matches") only
appear once the import finishes or pauses. Not yet tried on a phone.

## 2026-12-02 -- Lean context methodology re-evaluated; nothing added

User asked to apply the lean-context-methodology skill "if we didn't
already". It was applied on 2026-10-13 (entry above), so this was the
P2 re-evaluation of the parts left out then, not a restructure.
`check_assumptions.py` on Claude Code 2.1.334:
- A1 (full CLAUDE.md injected): HOLDS (850 words injected = file size).
  CLAUDE.md is still 850 words; no split needed.
- A2 (stale sub-agent snapshot): INCONCLUSIVE (no session committed
  CLAUDE.md mid-session and then spawned a sub-agent). Docs still say
  sub-agents load CLAUDE.md at spawn -> re-read rule stays out.
- A3 (large outputs truncated): HOLDS, 208 truncation/persisted-output
  markers in recent transcripts, but none found on a required full read:
  every must-read-in-full file is under 3,000 words (product-brief 2,886,
  tools-track 1,510, content.md 860) and comes back whole -> `read_full.py`
  stays optional. Revisit if a required file passes ~10k words.
- A4 (transcripts parse): HOLDS -> measurement kit possible, but not
  installed: ~0.5-0.7% of a weekly limit per agent, and no question
  needs proof.
- A5: `.claude/rules/` with `paths:` still used for code-area rules.
- A6: CLAUDE.md is still directly editable -> edit scripts stay out.
Decision (user agreed): no changes to CLAUDE.md, conventions or scripts;
the P2 re-evaluation item is closed. Sizes today: TODO 908 words,
project-log ~7,100 (bounded reading keeps startup cost flat).

## 2026-12-06 -- First phone test: fixes, writing in quizzes and reviews, ready-made decks

User tried the app on their Android phone (2026-12-03) and reported seven
things, plus asked for writing inside quizzes. Asked first: how to make the
topic and Pokémon decks given content.md's rule that decks Claude picks are
learner content and never bundled. User chose "both": dictionary-rule decks
ship with the dictionary data, hand-picked ones go to their own profile; and
for Pokémon: game words, Gen 1 names, move and type names.

Fixes from the phone test:
- **Answer sounds** (`src/ui/sounds.ts`): chime for right, soft low tone
  for wrong, fanfare at the end of a quiz, review session or clean written
  character. Made with Web Audio on the device (no sound files, nothing
  copied); Settings → Sounds (`display.sounds`, absent = on).
- **"Slower" sounded the same**: rate 0.6 → 0.5 (`slowRate`). A single kana
  is one short syllable, so the difference may still be small; to recheck
  on the phone.
- **Kana stats colours**: tiles were coloured only after 3 answers, so 100%
  on one answer stayed grey. Now coloured from the first answer by the share
  right in the last 10: 80%+ green, 50-79% yellow, under 50% red; the
  legend shows the ranges; "(few answers yet)" in the label.
- **File picker overflowed its panel** on Android Chrome: width 100%.
- **Writing looked wrong (い too far apart, く too wide)**: an accepted
  stroke was replaced by KanjiVG's model stroke, so the learner saw
  KanjiVG's reference style, not their own writing. Now their own ink stays;
  when the character is done, the model is drawn thin on top for comparison.
  KanjiVG data itself is unchanged (open data, never edited).
- **Back to Home after leaving the browser**: Android Chrome reloads tabs
  it put to sleep. The open screen, back path and search text are kept in
  sessionStorage and restored (`src/App.tsx`); progress inside a quiz or
  writing session is not.

Writing in quizzes:
- Kana quiz question type "See romaji, write kana" (`writeKana`): drawn on
  the writing pad (a stroke shown after 2 misses); right when every stroke
  was right first time. Single characters only (no きゃ); same "no second
  right answer" rule as romaji → kana; falls back to pick-the-kana when a
  character has no stroke data. Tests extended (exhaustive options test,
  askable rules).
- Deck answer modes "Write it" and "Mixed": a "say it in Japanese" card is
  answered by writing the word character by character (`WriteAnswer`);
  ー and punctuation are filled in. Graded by strokes, not time: clean =
  Good, misses = Hard, a hint needed = Again (`writtenGrade`). Mixed gives
  each card choice, typing or (about a third of writable cards) writing.

Ready-made decks:
- **Deck pack format** (`src/domain/deckPack.ts`): one JSON file per deck;
  `parseDeckPack` refuses packs without a selection rule (open data) or a
  maker (made on request), and cards with a field whose source isn't
  recorded. `addDeckPack` adds a pack once (`deck.fromPack.id`).
- **From the dictionary** (`npm run decks:build`, part of data:build;
  `public/dict/starter-decks.json`): most common words (200), common verbs
  (150), い-adjectives (100), な-adjectives (100), all chosen by word class
  + JMdict frequency only. JMdict's field tags were tried for topics and
  rejected: "food" includes 白 and 爆弾 (one sense is a food term).
- **Made for the user** (git-ignored `personal/decks/` → `npm run
  my-decks:build` → `personal/out/`, served only by the dev server at
  /my-decks/, never in a build): Food and drink, Jobs, Describing things,
  Animals, Family, Body, Colours, Places, Weather (JMdict words by
  reference, so meanings come from the dictionary); Pokémon game words
  (62; 素早さ isn't in JMdict, left out) and types (15) as JMdict words;
  Pokémon moves (60) and Gen 1 names (151) as own cards, every field
  recorded as AI-written, deck labelled to be checked. Every matched word's
  first meaning was checked by eye.
- **Usual spelling**: words JMdict tags "usually written using kana alone"
  (uk) now show in kana on cards and search results (コーヒー, not 珈琲).
Verified: `npm test` 256/256, typecheck and build clean. In Chrome: screen
kept after reload, file picker inside its panel, own strokes kept with the
model on top, kana quiz writing question answered and marked right, ready
decks listed (13 personal + 4 dictionary), Pokémon names deck added and a
production card asked as writing (スピアー); /my-decks/ refuses paths
outside its folder; no console errors; test databases deleted. Not yet on
the phone. Found: adding a deck makes every card due at once (the names
deck alone is 302 review cards); a daily limit for new cards is the next
item. Multiple choice rarely came up in "Mixed" for own cards (typing was
used instead); not investigated yet.
