# Japanese content conventions

Read in full for any work that creates or changes Japanese learning content:
lessons, example sentences, dictionary data, register/usage labels, audio, or
AI-generated material. Seeded from `docs/product-brief.md` ("Content quality
and privacy requirements", "Register, slang, and natural speech", "Authentic
media practice"). The full content style guide and Japanese review checklist
are a Phase 0 deliverable (see `docs/TODO.md`) and will be added here.

## Content kinds

Every piece of Japanese content is exactly one of these kinds. Its kind decides
who vouches for it and how the UI labels it. Records carry it in a dedicated
`origin` field (not `source`, which names the specific source; not `kind`,
which the code already uses for item types).

1. **Rule-generated** (kana tables, conjugation, numbers, counters, romaji
   conversion): produced by code from well-defined rules. Irregular forms
   must come from a **cited reference** named in a code comment, never from
   memory alone, and tests must accept every variant the reference lists
   (e.g. じっぷん/じゅっぷん). No fluent review needed.
2. **Open reference data** (JMdict, KANJIDIC2, KRADFILE/RADKFILE, KanjiVG,
   Tatoeba, ...): shown as the source has it, credited in the UI, never
   labelled "reviewed by us". Record the exact licence version before the
   data ships. Never silently edit it. Specifically:
   - The source's own tags (JMdict `male`, `fem`, `vulg`, `sl`, `col`, ...)
     are shown in a separate "dictionary tags (JMdict)" area, never mapped
     into our reviewed `register` labels. Gender tags get fixed qualifying
     wording ("JMdict tags this as ...; actual usage varies").
   - Tatoeba sentences are labelled community examples; check each audio
     file's licence separately (some are NonCommercial).
   - Level lists record their source and scale. KANJIDIC2's `jlpt` field is
     the old 4-level scale, not N5-N1; community N-level lists are labelled
     unofficial.
3. **Learner content** (the learner's own decks, cards, notes, and decks
   Claude makes for the learner on request): belongs to the learner, kept
   separate from app content, never bundled with the app. In a deck made on
   request, every field records where it came from: copied from a named open
   source (e.g. JMdict) or "AI-written", with `generatedBy` set. The deck is
   labelled "made by Claude on request, check against the source".
4. **Authored teaching content** (lessons, dialogues, grammar explanations,
   register advice, usage notes, corrections we write): everything below
   applies; needs fluent review before it is taught as fact.
5. **Third-party exercises and texts**: only from sources whose licence allows
   the intended use (check NonCommercial terms against any paid plan), with
   source, licence and attribution stored and shown, presented as the source
   wrote them, never labelled "reviewed by us". Commercial textbooks (Genki,
   Japanese for Busy People, Minna no Nihongo, ...) are never copied, even
   with attribution; they may be named or linked.

Cross-cutting rules:

- **AI-written content** is never kind 1, 2 or 5: it is kind 3 (made for the
  learner on request, labelled AI-written) or kind 4 (needs review).
- **Derived content** takes the lowest-trust kind among its inputs: a
  conjugated JMdict verb is kind 1 + 2 (credit both); readings guessed by a
  tokenizer are labelled as automatic and may be wrong (今日, 人).
- **Overrides** that correct open data are our own claims: kind 4.
- **Device text-to-speech** is runtime rendering, not content: always
  labelled synthetic, and fed the kana reading so it doesn't guess kanji
  readings.

Real incident: on 2026-11-05 the user suggested collecting exercises from Genki
and Japanese for Busy People with a source mention; attribution does not grant
permission to copy, so kind 5 requires a reuse licence. An independent review
the same day found the first draft of these kinds let JMdict gender tags and
Claude-written deck fields through unlabelled; the rules above close that.

## Quiz content rules

- **Never offer a second correct answer** in multiple choice: exclude
  options that share a meaning with the answer, and homophones in listening
  questions.
- Explanations of why an option is wrong use **data facts only** (its
  meaning, word type, reading from the source), never invented explanations.

## Required metadata for every course item

Applies to kind 4.

Source, level, reviewed meaning, example context, audio status, review status.
Until a fluent Japanese reviewer has checked an item, its review status is
`unreviewed` and any developer-written Japanese is labeled placeholder.

## Register and usage labels

- Explain meaning in context, who says it to whom, a neutral/polite
  alternative, tone (casual, blunt, playful, rude, dated, regional,
  online-only, theatrical), medium, and recognize-vs-safe-to-use.
- Labels are human-reviewed; show uncertainty where usage varies.
- No unqualified "men's Japanese" / "women's Japanese" claims.

## AI-generated material

- AI must not decide language facts from free-form output alone; ground it in
  reviewed vocabulary, grammar, examples and labels, and have it say so when
  unsure.
- Store the prompt or generation metadata where practical, and route the
  material to human review before it becomes core content.

## Sources and rights

- Original material first. Third-party text or media only with a recorded
  source, license, permission, attribution and allowed use.
- Public availability is not permission to republish. Removing names does not
  remove copyright or privacy risk.
- Forum material is written/online register, not spoken dialogue.
- Synthetic (TTS) audio is labeled synthetic; readings and prosody need
  review.
