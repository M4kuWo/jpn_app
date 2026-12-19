// Builds the ready-made decks that ship with the dictionary data:
// public/dict/starter-decks.json, from the already-built JMdict chunks.
//
//   npm run decks:build      (also part of `npm run data:build`)
//
// Every deck is selected by a stated rule (word class + JMdict's own
// frequency ranking, src/domain/deckPack.ts), never hand-picked, so it is
// open data (content kind 2) under JMdict's licence (CC BY-SA 4.0), credited
// in the app. Hand-picked topic decks are learner content and live in
// personal/ instead (scripts/build-my-decks.ts).

import { readFileSync, writeFileSync } from 'node:fs'
import { type DeckPack, starterPacks } from '../src/domain/deckPack'
import type { CompactEntry, DictionaryMeta } from '../src/domain/jmdict'

const dir = new URL('../public/dict/', import.meta.url)
const meta = JSON.parse(readFileSync(new URL('jmdict-meta.json', dir), 'utf8')) as DictionaryMeta
const entries = meta.chunks.flatMap((name) => JSON.parse(readFileSync(new URL(name, dir), 'utf8')) as CompactEntry[])
const packs: DeckPack[] = starterPacks(entries, meta.version)
writeFileSync(new URL('starter-decks.json', dir), JSON.stringify(packs))
for (const p of packs) console.log(`${p.name}: ${p.words.length} words`)
