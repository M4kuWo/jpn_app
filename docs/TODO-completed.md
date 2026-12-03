# Completed TODO items: archive

Full original text of items closed in `docs/TODO.md`. History, not a task
queue, and not startup reading.

## Brief's first task: technical direction (closed 2026-10-13)

Inventory, first vertical slice, data model, architecture comparison and first
step, written in `docs/technical-direction.md` and approved. Follow-ups are
live in `docs/TODO.md`: Step 1 domain core (P0), reviewer search (P1),
Phase 0 deliverables and Phase 1 slice (P1).

## Step 1: domain core (closed 2026-10-13)

Vite + React + TS + Vitest project; domain types, simple scheduler behind
`Scheduler`, single review queue, unit tests (`docs/technical-direction.md`
section 5). Follow-up: Step 2 storage + backup (P0 in `docs/TODO.md`).

## Step 2: local storage + backup (closed 2026-10-29)

IndexedDB via Dexie for learner-owned data; store operations; JSON
export/import with validation; tests. Follow-ups: merge-on-import arrives with
sync (not yet a TODO item; Phase 1 slice covers "available on mobile and web");
Step 3 first screens (P0 in `docs/TODO.md`).

## Step 3: first screens (closed 2026-10-29)

Dictionary search (kanji, kana, romaji, English) → entry → save with tags →
learner notes, on a 10-word placeholder dataset. Follow-ups: review and
backup screens (Step 4, P0); real dictionary data (JMdict subset, licensing
check) is still part of Phase 1 in `docs/TODO.md`.

## Step 4: review and backup screens (closed 2026-10-30)

Review session (meaning, reading, listening, production prompts; device TTS
labelled synthetic; grades show next interval; keyboard shortcuts; session
capped at the daily target) and backup screen (export download; import with
preview, replace warning, and readable errors). Follow-ups: Step 5 café
lesson (P0); phone test (P0, user).

## T1a: design system, settings, kana data and chart (closed 2026-11-06)

Playful tokens (light/dark/system), self-hosted fonts with a learning-font
setting (5 typefaces), bottom navigation, Settings (theme, font, backup),
rule-generated kana data with tests, interactive kana chart. Follow-ups:
T1b kana quizzes (P0); design system continued (P1).

## T1b: kana quizzes (closed 2026-11-20)

Quiz setup (script, rows, question types, length, focus), four question
types (kana→romaji, romaji→kana, typed romaji with typo override,
listening), look-alike distractors computed from KanjiVG, results with
"practise these again", per-kana stats with confusions and a weak-kana
quiz, deletable quiz history included in backups (format v2). Follow-ups:
"Kana quiz follow-ups" (P2); phone test (P0, user); pen input with T5 (P1).

## T2: real dictionary data (closed 2026-11-21)

T2a content model (`origin`, licence required for open data, one label per
content kind, JMdict tags kept apart from `register`); T2b JMdict (build
script, IndexedDB import with resume, indexed search, entry details,
Sources screen, credit footers); T2c KANJIDIC2 kanji pages, kanji in
words, words with a kanji; T2d former-JLPT label for kanji. Follow-ups:
"Radical search" and "Vocab JLPT levels" (P2), "Dictionary follow-ups"
(P2), "Update dictionary data monthly once deployed" (P2), phone test (P0,
user).

## T3: decks and flashcards (closed 2026-11-21)

T3a own cards (Anki-style layouts, per-field sources, "made on request"
label) and decks as filters on the one queue; T3b answer modes (flip,
multiple choice with shape/sound/topic distractors, typed with romaji→kana,
automatic) with auto-grading; T3c Anki .apkg and CSV import (dictionary
words linked to the one item) and CSV export; T3d FSRS option with history
replay; T3e Home screen and progress stats (heatmap, card stages, recall,
forecast). Follow-ups: "Deck follow-ups" (P2); "Design system, continued"
(P1) for motion and empty states.

## T4: reading helper (closed 2026-11-21)

Lindera + IPADIC analyser (chosen over the unmaintained kuromoji.js),
downloaded once on request; tappable words with conjugation kept together
and JMdict-backed compounds; entry ranking by reading and part of speech;
potential-verb fallback; save with sentence to the one item; "I know this";
known-word coverage; furigana modes; sentences on entry pages and review
cards; backup v4. Follow-ups: "Reading helper follow-ups" (P2); phone test
(P0, user).

## T5: kanji trainer with pen; conjugation, number and counter drills (closed 2026-11-21)

KanjiVG stroke data built and fetched on demand; stroke-order animation on
kanji pages; writing practice (trace, guided, from memory) with per-stroke
checking of shape, direction, position and order and pen palm rejection;
conjugation drills from JMdict word classes; number and counter drills;
every irregular form from a cited source, gaps left out. Follow-ups:
"Writing and drill follow-ups" (P2); phone/pen test (P0, user).

## Design system, continued (closed 2026-11-28)

Tokens, light/dark and fonts (T1a) and the home screen (T3e) came first;
this closed it with gentle motion (screen fade-in, answer pop/nudge, motion
tokens), one reduced-motion rule set for the device setting and a new
Settings → Motion choice, and a shared empty-state component used across
Home, review, Study, decks, dictionary and drills. Detail: project log
2026-11-28. Follow-up: search during dictionary import ("Dictionary
follow-ups", P2).

## Re-evaluate the methodology parts left out on 2026-10-13 (closed 2026-12-02)

Asked to re-run `check_assumptions.py` after ~5-10 sessions and decide on
the sub-agent re-read rule (A2), mandatory `read_full.py` receipts (A3),
instruction-file edit scripts (A6) and the measurement kit (A4). Result on
Claude Code 2.1.334: none added (A2 inconclusive, docs unchanged; A3 holds
but no required read is large enough to be cut; A4 works but costs agents
nobody needs; A6 CLAUDE.md still editable). Detail: project log 2026-12-02.
Revisit if a must-read-in-full file passes ~10k words.
