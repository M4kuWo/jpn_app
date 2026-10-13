# Japanese content conventions

Read in full for any work that creates or changes Japanese learning content:
lessons, example sentences, dictionary data, register/usage labels, audio, or
AI-generated material. Seeded from `docs/product-brief.md` ("Content quality
and privacy requirements", "Register, slang, and natural speech", "Authentic
media practice"). The full content style guide and Japanese review checklist
are a Phase 0 deliverable (see `docs/TODO.md`) and will be added here.

## Required metadata for every course item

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
