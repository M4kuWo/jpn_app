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
- [ ] **Try the app on the Android phone (user).** First tried 2026-12-03;
  fixes from that test are in (project log 2026-12-06): recheck "Slower",
  sounds, writing pad, staying on the same screen. `npm run data:build`
  (now with ready-made decks) and `npm run my-decks:build` (your own decks)
  once, then `npm run dev:phone`.

## P1

- [ ] **Daily limit for new cards.** Adding a deck makes every card due at
  once (Pokémon names alone: 302). Introduce at most N new cards per day
  (setting), counted the same in the due counts, Home and deck stats.
  Background: project log 2026-12-06.
- [ ] **Check the Pokémon names and moves decks (user).** Written by Claude
  from memory, labelled AI-written; compare with a reliable list.

Tools track (`docs/tools-track.md`; any finished tool can be used in any order):

- [x] **Design system, continued.** Done 2026-11-28; see
  `docs/TODO-completed.md`. Follow-up: search during dictionary import
  (in "Dictionary follow-ups", P2).
- [x] **T2: Real dictionary data.** Done 2026-11-21; see
  `docs/TODO-completed.md`. Deferred parts: "Radical search" and "Vocab JLPT
  levels" (P2).
- [x] **T3: Decks and flashcards.** Done 2026-11-21; see
  `docs/TODO-completed.md`. Follow-ups: "Deck follow-ups" (P2).
- [x] **T4: Reading helper.** Done 2026-11-21; see `docs/TODO-completed.md`.
  Follow-ups: "Reading helper follow-ups" (P2).
- [x] **T5: Kanji trainer with pen; conjugation, number and counter drills.**
  Done 2026-11-21; see `docs/TODO-completed.md`. Follow-ups: "Writing and
  drill follow-ups" (P2).
- [ ] **Find a fluent Japanese reviewer (user).** Unblocks the lessons track.
  Until then authored Japanese stays `placeholder`/`unreviewed`.

## P2

- [x] **Re-evaluate the methodology parts left out on 2026-10-13.** Done
  2026-12-02, nothing added; see `docs/TODO-completed.md`.
- [ ] **Update dictionary data monthly once the app is deployed.** EDRDG
  licence condition (section 4): rerun `npm run dict:build` and redeploy.
  Not needed while the app runs only locally. Background: project log
  2026-11-21.
- [ ] **Radical search (KRADFILE/RADKFILE), deferred from T2c.** KRADFILE
  uses whole kanji as stand-ins for radical shapes (化 for 亻, 艾 for 艹);
  EDRDG publishes no mapping, so components can't be shown as a
  decomposition without a cited source. Use for multi-radical lookup and
  kanji distractors (T3/T5). Background: project log 2026-11-21.
- [ ] **Vocab JLPT levels, deferred from T2d.** No official lists since
  2010; only add a community list after a licence check, labelled
  unofficial (content.md). Kanji show KANJIDIC2's former 4-level scale.
- [ ] **Deck follow-ups (from T3).** Answer modes only apply in deck
  sessions ("review everything" is flip); importing a CSV into an existing
  deck with column mapping; turning a skill off in a deck leaves its
  review cards in the queue; Anki media and review history not imported;
  CSV export not clicked in a browser (would download a file). In "Mixed" mode own cards were
  almost always typed, rarely multiple choice (seen 2026-12-06; not
  investigated). Background:
  project log 2026-11-21 (T3a-T3e).
- [ ] **Dictionary follow-ups (from T2b).** Show JMdict tags (e.g. vulgar,
  gender) on review cards too; loanword source language (`lsource`) not
  shown yet; names (e.g. Pokémon) are in JMnedict, not JMdict (separate
  licence check); while the dictionary imports, search restarts on every progress
  update, so results only appear when the import ends (project log
  2026-11-28).
- [ ] **Reading helper follow-ups (from T4).** IPADIC readings can be wrong
  (一人 → いちにん); consider UniDic (46 MB) as an option or override readings
  from the chosen entry; ん/んだ lookups; run analysis in a Web Worker if long
  texts feel slow on the phone; cloze cards from saved sentences (tools-track
  "cloze"). Background: project log 2026-11-21 (T4).
- [ ] **Writing and drill follow-ups (from T5).** Needs a fluent reviewer or
  a fuller cited source: ある's negative, な-adjective forms, 7人 (ななにん?),
  分 for 7/9, counters 本 匹 杯 個 枚 冊 回. Not built yet: handwriting as an
  answer mode in reviews: done 2026-12-06 ("Write it" / "Mixed"); writing/drill history
  and stats, open "draw to search" (needs a recognizer library, licence
  check). Try with a real pen (Apple Pencil, Android stylus). Background:
  project log 2026-11-21 (T5).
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
