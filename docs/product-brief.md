# Japanese Learning App Project Brief

> **Decision note (2026-11-05, added in the project, not part of the original
> brief):** the app is split into a **tools track** (kana, kanji, dictionary,
> flashcards, drills; built first, see `docs/tools-track.md`) and a **lessons
> track** (the guided course below; paused until a fluent reviewer is
> available). Where this brief's MVP scope or ordering conflicts with
> `docs/tools-track.md` (e.g. handwriting, deck modes, kana-first practice),
> the tools-track document wins for the tools track. The lessons track still
> follows this brief.

## Purpose

Build a mobile-first Japanese learning app that helps learners make steady progress across vocabulary, kana and kanji, grammar, listening, reading, and speaking. The app should combine the best parts of a guided course and a flexible spaced-repetition system, while connecting study to natural Japanese and real communication. A useful web and desktop experience should support longer reading, dictionary work, deck editing, and progress review.

The product should solve the fragmentation problem: learners currently combine course apps, flashcards, kanji tools, grammar references, dictionaries, and media tools, then manually coordinate them. The app should connect those activities through one learner profile and one shared content model.

This brief is the product direction and implementation guide for Claude. Work incrementally. Explain decisions in plain English, keep the architecture understandable, and prefer a working vertical slice over a large speculative framework.

## Product vision

The core learning loop is:

1. Meet useful Japanese in a clear lesson or meaningful context.
2. Understand its meaning, form, pronunciation, and social use.
3. Retrieve it from memory after a suitable delay.
4. Recognize it again in new sentences, audio, and reading.
5. Use it to communicate something.
6. Get specific feedback and have the app bring back what needs more practice.

Every major feature should strengthen this loop. The product should optimize for long-term learning and real comprehension, not streaks, taps, or a large count of completed cards.

## Primary users and goals

The first version should serve adult beginner and lower-intermediate learners who want practical Japanese. The course should work well for someone who knows or is learning hiragana and katakana, has basic vocabulary, and needs a structured path through grammar, kanji, listening, and conversation.

The initial default path should focus on everyday communication and travel: greetings, ordering, directions, hotels, transport, shopping, asking for help, and basic social conversation. Examples can also use learner-selected interests such as games and Pokémon, as long as the Japanese is useful and clearly labeled by tone and context.

Over time, support distinct goal paths:

- Practical conversation and travel
- Reading and media comprehension
- Work and polite Japanese
- JLPT preparation
- Custom learner-defined goals

These paths should share vocabulary, grammar knowledge, review history, and dictionary entries where possible. A learner should not have to relearn the same item in separate courses.

## Product principles

- Teach natural, useful Japanese and explain why a phrase works.
- Give learners a clear course path without locking them into one rigid syllabus.
- Start kana-first and introduce kanji gradually, always connecting kanji to vocabulary and sentences.
- Distinguish understanding, reading, listening, pronunciation, and production as related but separate abilities.
- Support multiple valid answers when Japanese allows them; explain differences instead of grading only against one English translation.
- Label formality, register, age, region, medium, and naturalness carefully. Do not present stereotypes as universal rules.
- Use AI to personalize practice and explain content, not as the sole authority for Japanese correctness.
- Give learners control of their saved words, notes, and decks, with clear export and backup options.
- Make a useful free or low-cost core possible; do not make essential learning depend on paid API calls.

## Core product areas

### 1. Guided course

Create short lessons with a clear objective and a predictable sequence: example or dialogue, meaning and grammar explanation, focused practice, listening or reading, and a small production task. Show the learner what they should be able to do after a lesson.

The curriculum should balance understandable input, deliberate language study, output, and fluency practice. Use an established textbook or framework as research and sequencing guidance, but do not reproduce copyrighted textbook pages or exercises without permission. Start with a small, reviewed original curriculum rather than attempting to generate a full course automatically.

Display preferences should include kana-first, kanji with furigana, gradual furigana reduction, and optional romaji support during onboarding. Explain grammar in plain English and use Japanese examples at the learner's current level.

### 2. Built-in dictionary and personal vocabulary

The dictionary is a central app feature, not an isolated utility. Every lesson, reading, and review item should link into it.

Dictionary entry requirements for the first useful version:

- Search Japanese spelling, kana reading, and English meaning.
- Show readings, meanings, common forms, example sentences, and audio when available.
- Explain distinctions between near-synonyms and common collocations where content is available.
- Show kanji used in the word and link to their other vocabulary connections.
- Label register and usage context, including polite, neutral, casual, slang, written, spoken, dated, regional, or potentially rude when verified.
- Let the learner save a word, add tags, write a private note or mnemonic, and add it to one or more decks.
- Preserve the source context when a learner saves a word from a lesson or reading.

Learner-authored notes and mnemonics must be clearly distinct from verified dictionary content. Example: the learner's note “this kanji reminds me of a fish” is a personal memory aid, not an official kanji etymology.

Potential later features: handwriting lookup, radical search, camera/OCR lookup, browser or share-sheet capture, and deeper morphology search. Do not build these before search, saving, and review work reliably.

### 3. Kanji, kana, and vocabulary learning

Teach kana through recognition, typing, and optional handwriting practice. Introduce kanji in useful words, with readings and example sentences. Avoid making isolated character memorization the main course.

Practice should support several directions: sound to meaning, kanji to reading, reading to meaning, meaning to Japanese, and word-in-context recognition. Track these directions separately enough that recognizing a word does not automatically mean the learner can produce it.

Use spaced retrieval for durable memory. Keep the scheduling algorithm behind a small interface so the app can begin with a simple, transparent scheduler and later adopt or evaluate a stronger algorithm such as FSRS. Do not implement multiple unrelated review queues for the same word.

### 4. Custom decks and review

Learners should be able to create decks from dictionary entries, course material, kanji, grammar, and saved reading or media items. Allow tags, notes, custom examples, and deck-specific learning goals. Keep content ownership and export in mind from the start.

Do not force every card into a Japanese-front/English-back translation format. Support different prompts such as audio recognition, reading, contextual meaning, choosing an appropriate phrase, and active production. Begin with a small number of reliable card types and add more only when they improve learning.

If an item appears in a course, a custom deck, and a saved-word list, treat it as the same underlying item with linked contexts. Schedule reviews coherently and let the learner select which skill to emphasize.

### 5. Register, slang, and natural speech

Teach learners to recognize a broad range of speech while learning when they should use it. The course should progress from standard polite and neutral Japanese to casual conversation, contractions, fillers, common slang, and rougher or highly contextual forms.

For an expression, explain:

- Meaning in the example, not just a literal translation
- Who might say it, to whom, and in what situation
- A neutral or polite alternative
- Whether it sounds casual, blunt, playful, rude, dated, regional, online-only, or theatrical
- Whether it is common in speech, writing, social media, or a particular genre
- What a learner should recognize versus what is safe to use themselves

Use short paired examples to compare the same intention across settings, such as speaking to a friend, a shop worker, and a manager. Use human-reviewed labels, with uncertainty shown when usage varies. Do not make unqualified claims that a phrase is simply “men's Japanese” or “women's Japanese.”

### 6. Listening, speaking, and AI practice

Build listening into normal lessons, not only a separate audio tab. Include replay, slower playback, sentence-level audio, comprehension checks, and gradually less support. Use multiple voices and natural pacing as the learner advances.

Conversation practice should have a communicative goal, such as ordering a meal or asking for directions. The AI partner should accept valid responses, keep the interaction at the learner's level, and allow the learner to request a hint or explanation. Feedback should identify the specific issue, show a natural alternative, and explain tone or grammar without overwhelming the learner.

AI should not decide language facts from free-form model output alone. Ground it in reviewed vocabulary, grammar, examples, and register labels. Where it is unsure, it should say so or avoid making a definitive correction. Log feedback quality in a privacy-conscious way so incorrect patterns can be found and fixed.

For pronunciation practice, begin with learner-controlled recording and comparison to clear reference audio. Do not claim a speech score is a reliable measure of fluency. Speech recognition should be optional and should not block learners whose environment, accent, or device makes it unreliable.

### 7. Authentic media practice

Practice with movie dialogue, interviews, manga, podcasts, and online discussions could make the app much more engaging and teach natural expressions. Build this through a rights-aware content pipeline.

- Start with original conversations written and reviewed for the app.
- Add recordings and text contributed with explicit permission or licensed for the intended app use.
- For external material, prefer linking to the source or integrating through authorized APIs rather than copying media into the app.
- Treat public availability as different from permission to republish. Removing names does not remove copyright, platform terms, or all privacy risks.
- Keep source, license, permission, attribution, and allowed-use records for every excerpt.
- Exclude sensitive personal stories and identifying details from any user-generated source material.
- Label synthetic audio as synthetic. Do not imply it is the original speaker's voice.

Forum material can be useful for online register and written slang. It should not automatically be presented as spoken dialogue. TTS can help prototype listening exercises, but Japanese readings and conversational prosody require review. Use human recordings or rights-cleared media for material where natural voice quality is central.

### 8. Mobile, web, and desktop experience

Mobile is the primary daily experience: lessons, audio, quick dictionary lookup, saving words, and review. The app should handle temporary offline use and sync safely when online.

Web/PC should be a first-class companion for long reading, dictionary exploration, editing notes and decks, typing longer responses, and viewing progress. Keep one account and one learning history across devices. Make backup and export straightforward.

Before choosing a framework, compare current options against the real constraints: iOS, Android, responsive web, offline use, audio, accessibility, local storage, sync, and the developer's familiarity. Prefer a shared TypeScript domain model if it fits the selected stack, but avoid committing to a framework before a short technical spike.

## MVP scope

The MVP should prove that one connected learning loop works end to end. It should include:

1. A learner profile with goal, level, kana/kanji display preference, and daily study target.
2. A small original beginner course for practical situations, with clear grammar explanations and reviewed Japanese.
3. Basic vocabulary, grammar, kana, and kanji item models connected to lessons and examples.
4. A useful built-in dictionary with search, save, personal notes, and tags.
5. A single coherent spaced-review queue with at least a few prompt types.
6. Short listening exercises with reviewed audio.
7. Simple sentence or role-play production with bounded, explainable feedback. AI may be an optional service, not a hard dependency for all lessons.
8. Progress based on skills and goals, plus export or backup of learner-created material.
9. A responsive mobile experience and a usable web version for dictionary and deck work.

Do not put full media licensing, unrestricted chatbot access, social networking, gamified world maps, OCR, handwriting recognition, or dozens of deck modes in the MVP. Keep their data and interface needs in mind without building them prematurely.

## Development phases

### Phase 0: Validate and design

- Turn this brief into product requirements and a small data model.
- Pick a narrow first learner goal and define what success means.
- Sketch the primary flows: onboarding, lesson, dictionary lookup/save, review, and deck editing.
- Compare framework and storage options, then document the choice and tradeoffs.
- Prepare a content style guide and Japanese review checklist.

### Phase 1: Build one vertical slice

Implement one complete practical lesson. A learner should encounter a small set of useful Japanese, understand it, listen to it, use it, look up and save a word, add a personal note, and review the item later. Verify that the same saved item is available on mobile and web or can be synced through a simple prototype.

### Phase 2: Make the course and review reliable

Expand the reviewed course content, improve scheduling, add multiple prompt directions, and track skill-specific learning. Test with real learners and fix confusing content before expanding the curriculum.

### Phase 3: Personal knowledge and speech nuance

Improve dictionary coverage, custom decks, kanji and vocabulary relationships, and the progressive register curriculum. Add reliable native audio and stronger content review tools.

### Phase 4: Media and advanced paths

Add permissioned media, source attribution, and goal-specific paths for reading, work, travel, and JLPT. Add external integrations only where they reduce friction and comply with content terms.

## Success measures

Measure whether learners can use what they studied, not only whether they opened the app.

- Delayed recall after meaningful intervals
- Listening comprehension for familiar and new examples
- Reading comprehension of new sentences containing taught material
- Ability to complete practical tasks with appropriate language
- Ability to choose speech appropriate to a situation
- Lesson completion and return rates without review backlogs becoming discouraging
- Accuracy and usefulness of feedback, tracked through review and learner reports
- Learner ability to export personal notes and decks successfully

Use a small pilot and pre/post tasks before making broad claims about effectiveness. Streaks and session counts can help diagnose engagement but are not learning outcomes by themselves.

## Content quality and privacy requirements

Every course item should have a source, level, reviewed meaning, example context, audio status, and review status. A fluent Japanese reviewer should verify language that will be taught as a fact, especially register, slang, pronunciation, and naturalness.

For AI-created material, store its prompt or generation metadata where practical, then route it for human review before it becomes core course content. Clearly separate user-generated notes from app-authored facts. Collect only personal data the app needs, protect learner recordings, and make recording optional with clear deletion controls.

## Instructions for Claude while working on this project

- Start by reading the existing repository and report what is already present before changing files.
- Convert this brief into a concise implementation plan and identify decisions that genuinely block progress. Resolve ordinary implementation choices with clear reasoning instead of repeatedly asking the user.
- Work in small, reviewable increments. After each vertical slice, run the relevant checks and explain what works, what changed, and what remains.
- Keep code modular and readable. Prefer straightforward TypeScript, `const`, arrow functions, and camelCase where appropriate.
- Do not add paid services, API keys, external accounts, or recurring costs without first presenting the concrete tradeoff. Keep the app usable when optional AI or TTS services are unavailable.
- Never fabricate Japanese curriculum or claim native-speaker validation that did not happen. Mark placeholder content clearly.
- Do not copy Genki or other textbook content, forum posts, manga, movie dialogue, or audio into distributable app content without a clear license or permission. Build original sample material for development.
- Explain unfamiliar technical terms briefly. The user can read code and work with AI-assisted development but is still building confidence writing application code independently.
- Keep the product's purpose visible: connect learning, memory, context, and use. Avoid building attractive side features that do not improve that path.

## First task for Claude

Inspect the repository and environment. Then return:

1. A brief inventory of existing files and technology, if any.
2. A proposed first vertical slice based on the MVP above.
3. A simple data model for learner, vocabulary, kanji, grammar, examples, audio, notes, decks, and review state.
4. A short comparison of suitable mobile/web architecture options, with a recommendation grounded in the user's devices and current environment.
5. The first implementation step, small enough to build and verify in one focused change.

Do not scaffold the entire product before the user reviews the technical direction. Once agreed, continue with the vertical slice and keep the repository runnable at each step.

## Reference principles

- Japan Foundation *Irodori* uses practical “Can-do” objectives as a curriculum model: https://www.irodori.jpf.go.jp/en/about.html
- Research on second-language spaced practice supports spaced rather than massed study for long-term retention: https://doi.org/10.1111/lang.12479
- Extensive-reading research supports including reading for language development: https://doi.org/10.1002/tesq.157
- Copyright and privacy review is needed before distributing third-party text or media. Japan's Agency for Cultural Affairs overview: https://www.bunka.go.jp/english/policy/copyright/system/

