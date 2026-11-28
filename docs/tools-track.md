# Tools track: requirements

Decided with the user on 2026-11-05. The app has two tracks:

- **Tools** (this document): dictionary, kana, kanji, flashcards/decks, reading
  helper, drills. Built from rules we can test, openly licensed reference data,
  and the learner's own content, so they don't wait for a fluent reviewer.
- **Lessons**: guided course content we author. Needs fluent review before it is
  taught as fact (see `docs/conventions/content.md`). Paused until a reviewer
  is available.

Which kinds of content each track may use, and how they're labelled, is defined
in `docs/conventions/content.md` ("Content kinds", "Quiz content rules"). Those
rules are binding; this document is requirements.

## Reference apps

The user wants the useful features of Anki, **Kana** and **Benkyō** (both by
App to Learn Pte. Ltd.; App Store ids 1454200955 and 1541592138), with a far
more pleasant UI than Anki. Feature inventory from their App Store pages
(2026-11-05):

- Answer by multiple choice, keyboard, or handwriting with recognition; an
  "automatic" mode that picks the input type by how well you know the item.
- Per-item directions: reading, writing, speaking, understanding.
- Drawing practice with stroke order; free drawing; draw-to-search.
- Smart quiz (struggling items), focus study of wrong answers, custom quiz
  scope (pick characters, least mastered, by streak, least reviewed, new).
- Redo a quiz; edit a result after a typo; pause a quiz to study the item.
- Per-item statistics and rankings, speed charts, history, streaks.
- Browse kanji/vocab by JLPT level, grade, frequency, category; custom lists;
  notes; furigana and reading-display settings; audio.
- Reminders; widgets ("Kanji of the Day"). Widgets need a native app; later.

From Anki: decks, custom card fields and layouts, tags, search/browser,
filtered/custom study, statistics and heatmap, import/export, FSRS scheduler.
Not copied: add-ons, Anki's sync server (we have backup; sync later).

## Practice structure

- A home screen lists all tools; the learner can switch freely between them.
  No track has to be finished before another is used.
- One review queue across everything (an item in several decks is still one
  item); sessions can be filtered by tool, deck, tag or skill.
- Keep sessions short and backlogs manageable (daily cap, focus modes).

## Question types

Each item can be practised in several directions (stored as separate skills),
and each direction can be asked in different ways:

- **Flip and self-grade** (Anki style).
- **Multiple choice** (4 options) with smart distractors, below.
- **Typed answer**: romaji converts to kana while typing; English answers
  accept any listed meaning.
- **Listening**: hear it (device TTS, labelled synthetic), choose or type.
- **Handwriting** with a pen or finger (kana, kanji), below.
- **Matching pairs** and **cloze** (fill the gap in the learner's own
  sentences) later.
- **Automatic** mode: easier input types for new or weak items, harder ones
  (typing, writing) as an item gets stronger.

Grading: auto-graded answers map to the scheduler's grades (wrong → again,
right → good, right but slow → hard). The learner can override a result that
was a typo, as in Kana.

## Smart distractors (user's key requirement)

Multiple-choice options must be **plausible for different reasons**, so the
answer can't be found by elimination (e.g. "only one option is a verb").
Example in Spanish for "fighting": peleando / pelear / combate / combatir.

Options are chosen from these similarity dimensions, mixed per question:

- **Same part of speech** as the answer: always (from JMdict tags).
- **Form**: other forms of the same word (戦う / 戦って / 戦った / 戦い), generated
  by the conjugation engine.
- **Meaning**: same topic or meaning field (shared deck/tag, gloss overlap,
  or an openly licensed semantic resource such as Japanese WordNet, after a
  licence check).
- **Sound**: similar readings: same length, one mora different, long vs short
  vowel (おばさん / おばあさん), small っ (きて / きって).
- **Shape**: look-alike kana (シ/ツ, ソ/ン, ぬ/め, わ/ね/れ), kanji sharing
  components (KRADFILE/KANJIDIC2) or known visual look-alikes.

Rules:

- Binding rules (no second correct answer; "why wrong" from data facts
  only) are in `docs/conventions/content.md`, "Quiz content rules".
- Difficulty adapts: closer distractors as an item gets stronger.

## Pen and handwriting

- Pointer Events tell pen, touch and mouse apart; Apple Pencil works in
  Safari on iPad, so the web app can support it.
- Palm rejection: while a pen is in use, ignore touch on the canvas. Set
  `touch-action: none` on the canvas so drawing doesn't scroll the page.
- Stroke-order animation and tracing from KanjiVG (covers kana and kanji).
- Checking a drawing **against the expected character** (stroke count, order,
  direction, rough shape) is built in-house against KanjiVG data.
- Open "draw to search" across thousands of kanji needs an existing
  recognizer library; check licences before choosing one.

## Data sources to use (licences to confirm before distribution)

| Data | Use | Licence (to confirm) |
|---|---|---|
| JMdict | Dictionary, part of speech, usage tags (in use since T2b) | EDRDG licence = CC BY-SA 4.0, confirmed 2026-11-20 at edrdg.org/edrdg/licence.html. Applies to derived files too. Conditions: credit on a Sources screen and on each web dictionary screen; a regular update procedure (monthly for web servers) |
| KANJIDIC2, KRADFILE/RADKFILE | Kanji info, components, radical search | EDRDG licence = CC BY-SA 4.0, confirmed 2026-11-20; KANJIDIC2 fields owned by others (SKIP codes, Pinyin, Four Corner, Morohashi, Spahn/Hadamitzky descriptors, Korean, De Roo) have their own terms: leave them out |
| KanjiVG | Stroke order for kana and kanji (in use since T5); kana look-alikes (in use since T1b) | CC BY-SA 3.0, confirmed from release r20260714 file header (© Ulrich Apel); derived data also CC BY-SA 3.0 |
| Tatoeba | Example sentences (community, quality varies) | Sentences CC BY 2.0 FR (some CC0); audio varies, some NonCommercial |
| Lindera (`lindera-wasm`) + IPADIC | Splitting pasted text into words (in use since T4; chosen over kuromoji.js, unmaintained since 2017) | Lindera MIT; IPADIC (mecab-ipadic-2.7.0-20070801, © NAIST/ICOT): redistribution allowed if its NO WARRANTY notice always comes with it, confirmed from Lindera release v6.2.0 NOTICE.txt on 2026-11-21 |
| ts-fsrs | FSRS scheduler | MIT |
| JLPT word lists | Browsing by level | No official lists since 2010; community lists only, labelled unofficial |

## Personal decks made on request

The user can ask Claude in a session to make a deck (e.g. Pokémon names and
game vocabulary) as an import file. Such decks are the user's personal
content: labelled "made by Claude on request, check against the source",
never bundled with the app.

## Custom exercise groups (decided 2026-11-05)

Anyone can create their own exercise groups (question + accepted answers +
optional choices, hint and source note), alongside decks. They are learner
content (kind 3): private to that learner, exported in their backup, never
distributed by the app. The user can ask Claude to make groups for their
personal use:

- **Original exercises** on a topic or grammar point (e.g. "practice for
  the grammar in Genki I lesson 3"), written by Claude and labelled
  AI-written.
- **Conversion** of exercises the user types or pastes from their own copy
  of a book into an import file, for their personal use.
- Claude does **not** reproduce exercises from commercial books from memory
  or from the web, even for personal use.

## Exercises from other sources

Only from sources whose licence allows reuse, with source, licence and
attribution stored and shown. Commercial textbooks (Genki, Japanese for Busy
People, Minna no Nihongo, ...) are never copied into the app, even with
attribution; the app may name or link them (e.g. "this topic is in Genki I,
lesson 3"). Learners can still build personal decks from their own books.
Our own rule-based drills (kana, conjugation, numbers, counters) need no
outside source.

## Visual design

Pleasant UI is a requirement, not polish: a consistent design system (colour
tokens, type scale, spacing), light and dark themes, gentle motion, respect
for system text size, large touch targets, good Japanese typography.

Chosen 2026-11-05 (mock-up: https://claude.ai/artifact/7tvNWGGcxRGXJs1or8Huux,
row "C2"): the **playful** direction (rounded cards, chunky offset shadows,
Nunito for UI text, purple accent), with:

- **Light and dark themes** from the start.
- **Textbook-style kana** (Klee One, OFL, Google Fonts) for learning
  characters: tiles, prompts, stroke practice. It keeps the stroke endings
  and separated strokes of handwriting (e.g. さ, き), which a rounded or plain
  sans font hides. Standard sans (Noto Sans JP) for ordinary Japanese UI text.
- **Colour only carries meaning**: unanswered options are all neutral; green +
  check icon = correct, red + cross icon = wrong (never colour alone).
- Later idea: a "font variety" drill showing the same kana in several
  typefaces, since real-world text uses many.

## Build order (the learner can still use any finished tool in any order)

1. Kana trainer (chart, quizzes in all input types, look-alike drills, stats).
2. Real dictionary data (JMdict, KANJIDIC2).
3. Decks and flashcards (custom fields/layouts, question types, smart
   distractors, Anki .apkg / CSV import, FSRS option, stats).
4. Reading helper (paste text → words → look up → add with sentence).
5. Kanji trainer with pen (stroke order, tracing, checking), and
   conjugation, number and counter drills.
