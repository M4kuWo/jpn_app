# Working conventions for this repo

A mobile-first Japanese learning app (with a web companion) that connects
lessons, a built-in dictionary, personal notes and decks, and one spaced-review
queue. The product direction lives in `docs/product-brief.md`; read it when a
route below points there, not every session.

Read `docs/TODO.md` before non-trivial work and before choosing a task.
For `docs/project-log.md` (append-only history): read the **3 most recent
complete entries, capped at 1,500 words**. If a complete entry would exceed
the cap, read only its heading and say so; never read an entry partially.
For anything older, search for it; don't read backwards linearly.

## Startup reading and task routes

Always read this file's universal sections: Startup reading and task routes,
Product guardrails, Working style, Review gate, Multi-phase task closure,
Logging, Safety / credentials. Routing grants no write, commit, push or
deploy permission.

Select routes from the actual behavior, data and operations involved, not
filenames or the task's label. Read every matching convention file in full
before acting. Combine routes for mixed work, and reroute before expanding
scope. If the scope is unclear, read all `docs/conventions/` files.

Rules tied to specific code areas go in `.claude/rules/*.md` with a `paths:`
frontmatter list, which Claude Code loads only when a matching file is
touched. Rules tied to a *kind of work* rather than to files go in
`docs/conventions/` plus a row here. Never `@`-import convention files.

| Trigger / task | Convention files | External prerequisites |
|---|---|---|
| Product scope, planning, choosing what to build next | none beyond universal | `docs/product-brief.md` (full), `docs/tools-track.md` (full) |
| Japanese content of any kind: lessons, examples, dictionary data, register labels, audio, generated drills, quizzes, decks made on request | `content.md` | relevant brief sections (search) |
| Tools track: kana, kanji, dictionary, flashcards/decks, quizzes, reading helper, drills, pen input | `content.md` | `docs/tools-track.md` (full) |
| App code: domain model, UI, storage, sync | `.claude/rules/` (path-scoped, as they appear) | relevant brief sections (search) |
| AI, TTS, speech recognition, or any external/paid service | `content.md` (AI-content rules) | brief "Listening, speaking, and AI practice" section |
| Documentation / process change | sections governing the change | review gate below still applies |

**Read depth:** "full" means the whole file. Anywhere else, read the complete
relevant entries or sections (found by searching the whole file for the
identifiers, concepts and older names involved), including later corrections,
never isolated matching lines. If relevance is unclear, read more.

**Long full reads:** for a required full read of a file too large to come back
in one piece, use `python3 scripts/read_full.py <file> --part 1`, then every
remaining part (`PART k/N`) with `--expect-sha <SHA256 from part 1>`. A
truncated preview is not a full read. (Optional for now; see the
re-evaluation item in `docs/TODO.md`.)

## Product guardrails

- Never fabricate Japanese curriculum or claim native-speaker validation that
  did not happen. Mark placeholder content clearly as placeholder. Each kind of
  content (rule-generated, open data, learner, authored, third-party) has its
  own labelling rules in `docs/conventions/content.md`.
- Don't copy Genki or other textbook content, forum posts, manga, film
  dialogue or audio into app content without a clear license. Write original
  sample material.
- Learner notes and mnemonics are always stored and shown as distinct from
  verified app content.
- No paid services, API keys, external accounts or recurring costs without
  first presenting the concrete tradeoff to the user. The app must keep
  working when optional AI or TTS services are unavailable.
- One underlying item per word/grammar point/kanji, linked to its contexts;
  never parallel review queues for the same item.

## Working style

- Small, reviewable increments; keep the repo runnable. After each slice, run
  the relevant checks and report what works, what changed, what remains.
- Straightforward TypeScript: `const`, arrow functions, camelCase, modular
  readable code.
- Explain unfamiliar technical terms briefly; the user is building confidence
  writing application code.
- Resolve ordinary implementation choices with stated reasoning; ask only
  about decisions that genuinely block progress.

## Review gate

Before changing this file, restructuring a referenced document, or adding a
convention every session must follow, get an independent review (another
model or tool, or a fresh session with no stake) with an explicit invitation
to find flaws. Re-verify the reviewer's concrete claims before acting.

## Multi-phase task closure

Before treating a multi-phase effort as closed, or moving on while one is
open, say so explicitly ("X is still left from this effort; move on
anyway?"). Shelving is fine as a stated decision, never by omission.

## Logging

Every real change (data model, content, logic, a design decision) gets a dated
`## YYYY-MM-DD -- title` entry in `docs/project-log.md`, append-only. A
`docs/TODO.md` item is a short pointer, never a second copy of the narrative.
Closed items become one-line pointers; their full text moves to
`docs/TODO-completed.md`. Before archiving, link each unfinished phase to a
live item. Write rules with the real incident that prompted them.

## Safety / credentials

Never commit secrets or paste them into chat. Learner recordings and personal
data: collect only what the app needs, keep recording optional, and provide
deletion controls.
