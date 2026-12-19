import type { CompactEntry } from './jmdict'
import { jmdictId } from './jmdict'
import type { AnswerMode, CardLayout, FieldSource, Skill } from './types'

// A deck pack: a ready-to-add deck in one JSON file.
//
// Two kinds (docs/conventions/content.md):
// - openData: selected from JMdict by a stated rule only (word class and
//   JMdict's own frequency ranking), no hand-picking; ships with the app's
//   dictionary data (public/dict/starter-decks.json, built by
//   scripts/build-starter-decks.ts) and is credited to JMdict.
// - madeOnRequest: picked by Claude for this learner (kind 3, learner
//   content); never bundled or committed. Words point at JMdict entries
//   (meanings and readings come from the dictionary); cards for things not
//   in the dictionary (Pokémon names) record each field's source, usually
//   AI-written. Labelled "made by Claude on request, check against the source".

export type DeckPack = {
  format: 'jpn-app-deck-pack'
  version: 1
  id: string // stable: the same pack is only added once
  name: string
  goal?: string
  skills: Skill[]
  answerMode?: AnswerMode
  origin: 'openData' | 'madeOnRequest'
  rule?: string // openData: how the words were selected
  madeOnRequest?: { by: string; date: string; request?: string }
  words: string[] // dictionary item ids (jmdict-…)
  layout?: CardLayout // for `cards`
  cards?: { fields: Record<string, string>; sources: Record<string, FieldSource> }[]
}

const skillsAll: Skill[] = ['meaning', 'reading', 'listening', 'production']
const modesAll: AnswerMode[] = ['flip', 'choice', 'typed', 'auto', 'write', 'mixed']

// Checks a pack read from a file; throws with a readable reason.
export const parseDeckPack = (data: unknown): DeckPack => {
  const p = data as Partial<DeckPack> | null
  const fail = (why: string): never => {
    throw new Error(`Not a usable deck pack: ${why}`)
  }
  if (!p || typeof p !== 'object' || p.format !== 'jpn-app-deck-pack') fail('wrong format')
  if (p!.version !== 1) fail(`version ${String(p!.version)} not supported`)
  if (typeof p!.id !== 'string' || !p!.id) fail('no id')
  if (typeof p!.name !== 'string' || !p!.name.trim()) fail('no name')
  if (!Array.isArray(p!.skills) || p!.skills.length === 0 || !p!.skills.every((s) => skillsAll.includes(s))) fail('bad skills')
  if (p!.answerMode !== undefined && !modesAll.includes(p!.answerMode)) fail('bad answer mode')
  if (p!.origin !== 'openData' && p!.origin !== 'madeOnRequest') fail('bad origin')
  if (p!.origin === 'openData' && !p!.rule) fail('open-data packs must state their selection rule')
  if (p!.origin === 'madeOnRequest' && !p!.madeOnRequest?.by) fail('made-on-request packs must say who made them')
  if (!Array.isArray(p!.words) || !p!.words.every((w) => typeof w === 'string' && /^jmdict-\d+$/.test(w))) fail('bad words')
  const cards = p!.cards ?? []
  if (cards.length > 0) {
    if (p!.origin === 'openData') fail('open-data packs hold dictionary words only')
    const names = new Set(p!.layout?.fields.map((f) => f.name))
    if (names.size === 0) fail('cards need a layout')
    for (const c of cards) {
      const fields = Object.keys(c.fields ?? {})
      if (fields.length === 0 || !fields.every((f) => names.has(f))) fail('a card has fields not in the layout')
      if (!fields.every((f) => c.sources?.[f])) fail('every card field must record its source')
    }
  }
  if (p!.words!.length === 0 && cards.length === 0) fail('empty')
  return p as DeckPack
}

// ---- Ready-made decks from JMdict (openData) ----

const common = (e: CompactEntry) => e.k.some((k) => k[1] === 1) || e.r.some((r) => r[1] === 1)
const firstPos = (e: CompactEntry) => e.s[0]?.p ?? []

const verbPos = /^(v1|v5|vk|vs-i|vs-s|vz)/

type StarterRule = { id: string; name: string; rule: string; test: (e: CompactEntry) => boolean; size: number }

export const starterRules: StarterRule[] = [
  {
    id: 'jmdict-common-words',
    name: 'Most common words',
    rule: 'the 200 most frequent common JMdict entries, by JMdict’s own frequency tags',
    test: () => true,
    size: 200,
  },
  {
    id: 'jmdict-common-verbs',
    name: 'Common verbs',
    rule: 'the 150 most frequent common JMdict entries whose first sense is a verb',
    test: (e) => firstPos(e).some((p) => verbPos.test(p)),
    size: 150,
  },
  {
    id: 'jmdict-common-i-adjectives',
    name: 'Common い-adjectives',
    rule: 'the 100 most frequent common JMdict entries whose first sense is an い-adjective',
    test: (e) => firstPos(e).some((p) => p === 'adj-i' || p === 'adj-ix'),
    size: 100,
  },
  {
    id: 'jmdict-common-na-adjectives',
    name: 'Common な-adjectives',
    rule: 'the 100 most frequent common JMdict entries whose first sense can be a な-adjective',
    test: (e) => firstPos(e).includes('adj-na'),
    size: 100,
  },
]

// Entries in JMdict frequency order (lowest rank first).
export const starterPacks = (entries: CompactEntry[], version: string): DeckPack[] => {
  const ordered = entries.filter(common).sort((a, b) => a.rank - b.rank || a.i - b.i)
  return starterRules.map((r) => ({
    format: 'jpn-app-deck-pack',
    version: 1,
    id: `${r.id}-${version}`,
    name: r.name,
    skills: ['meaning', 'reading'],
    answerMode: 'auto',
    origin: 'openData',
    rule: `${r.rule} (JMdict ${version}, CC BY-SA 4.0)`,
    words: ordered.filter(r.test).slice(0, r.size).map((e) => jmdictId(e.i)),
  }))
}
