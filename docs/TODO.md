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

- [x] **Step 1: domain core.** Done 2026-10-13; see `docs/TODO-completed.md`.
- [x] **Step 2: local storage + backup.** Done 2026-10-29; see `docs/TODO-completed.md`.
- [x] **Step 3: first screens.** Done 2026-10-29; see `docs/TODO-completed.md`.
- [ ] **Step 4 (proposed): review screen.** Work through due cards (meaning and
  listening prompts with placeholder TTS), grade again/hard/good/easy; plus
  a backup screen (export file, import with a replace warning).
  Awaiting user go-ahead.

## P1

- [ ] **Phase 0 deliverables.** Product requirements, narrow first learner goal
  and success definition, primary flow sketches, framework/storage decision
  record, content style guide + Japanese review checklist (into
  `docs/conventions/content.md`).
- [ ] **Phase 1 vertical slice.** One complete practical lesson through to a
  saved, noted, reviewed item available on mobile and web. Blocked on P0.

- [ ] **Find a fluent Japanese reviewer (user).** Until then all Japanese stays
  `placeholder`/`unreviewed`. Biggest content risk; see log 2026-10-13.

## P2

- [ ] **Re-evaluate the methodology parts left out on 2026-10-13.** After
  ~5-10 working sessions (or the first sub-agent-heavy task), run
  `python3 ~/.claude/skills/lean-context-methodology/scripts/check_assumptions.py`
  from the repo root and decide whether to add: the sub-agent "re-read
  CLAUDE.md from disk" rule (A2), mandatory `read_full.py` receipts (A3),
  the instruction-file edit scripts (A6), and the measurement kit (A4).
  Background: project-log entry 2026-10-13.

## P3
