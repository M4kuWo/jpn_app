# Project TODO

The roadmap: forward-looking and mutable. History lives in
`docs/project-log.md`; closed items' full text lives in
`docs/TODO-completed.md`.

**Keep every item short**: a checkbox, a bold one-line title, and 1-3 lines
of *current* status, pointing to the project-log entry for detail.

**Closed items are one-line pointers.** Before reducing a completed item to
an archive pointer, inspect every phase and follow-up it mentions. Link
each unfinished phase to a live item or its tracker. Don't archive an
unfinished phase just because the parent is checked.

Priority: P0 (do next / blocking), P1 (soon, real value), P2 (ongoing /
routine), P3 (blocked or parked; check the blocker first).

## P0

- [x] **Steps 1-4 (domain, storage, dictionary screens, review/backup).** Done
  2026-10-13 to 10-30; see `docs/TODO-completed.md`.
- [x] **T1a: design system, settings, kana data and chart.** Done 2026-11-06;
  see `docs/TODO-completed.md`.
- [x] **T1b: Kana quizzes.** Done 2026-11-20; see `docs/TODO-completed.md`.
- [ ] **Try the app on the Android phone (user).** `npm run dev:phone`, open the
  Network URL in Chrome on the same Wi-Fi. Never tested on a phone yet.

## P1

Tools track (`docs/tools-track.md`; any finished tool can be used in any order):

- [ ] **Design system, continued.** Tokens, light/dark and fonts are in
  (T1a); still to do: motion, empty states, a home screen.
- [ ] **T2: Real dictionary data.** JMdict + KANJIDIC2 (+ KRADFILE); confirm
  licence versions; compact format loaded into IndexedDB. Content-model work
  from the 2026-11-05 review: `origin` field on content, licence required for
  open data, JMdict tags shown separately from `register`, entry badge text per
  content kind (today every non-reviewed entry says "not yet checked by a
  fluent speaker"), JLPT source/scale.
- [ ] **T3: Decks and flashcards.** Learner-owned item type for cards not in
  the dictionary (e.g. Pokémon names). Custom fields/layouts, all question types,
  smart distractors, Anki .apkg / CSV import, FSRS option, stats, home screen
  with free switching between tools.
- [ ] **T4: Reading helper.** Paste text → words (kuromoji.js) → look up → add
  with the sentence as context; known-word coverage.
- [ ] **T5: Kanji trainer with pen; conjugation, number and counter drills.**
  KanjiVG stroke order, tracing and checking; palm rejection.
- [ ] **Find a fluent Japanese reviewer (user).** Unblocks the lessons track.
  Until then authored Japanese stays `placeholder`/`unreviewed`.

## P2

- [ ] **Re-evaluate the methodology parts left out on 2026-10-13.** After
  ~5-10 working sessions (or the first sub-agent-heavy task), run
  `python3 ~/.claude/skills/lean-context-methodology/scripts/check_assumptions.py`
  from the repo root and decide whether to add: the sub-agent "re-read
  CLAUDE.md from disk" rule (A2), mandatory `read_full.py` receipts (A3),
  the instruction-file edit scripts (A6), and the measurement kit (A4).
  Background: project-log entry 2026-10-13.
- [ ] **Kana quiz follow-ups (from T1b, 2026-11-20).** Decide whether kana
  join the single review queue (quiz history is practice-only today); い/り
  and other position-based look-alikes the raster method misses; "font
  variety" drill. Background: project-log entry 2026-11-20.
- [ ] **Exercise sources.** Evaluate openly licensed exercise/sentence sources
  (Tatoeba, Tae Kim's Guide, Wikibooks, Japan Foundation material) for
  licence terms; never copy commercial textbooks.

## P3

Lessons track (paused 2026-11-05 by user decision; blocked on a reviewer):

- [ ] **Step 5: the café lesson.** Can-do goal, dialogue with tappable words,
  one grammar explanation, listening, bounded production. Placeholder content.
- [ ] **Phase 0 deliverables.** Narrow first learner goal and success
  definition, flow sketches, content style guide + Japanese review checklist.
- [ ] **Phase 1 vertical slice.** One complete practical lesson through to a
  saved, noted, reviewed item on mobile and web.
