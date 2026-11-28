import type { VocabEntry } from './types'

// Conjugation drills (T5): content kind 1 (rule-generated) applied to JMdict
// words (kind 2), so it is labelled as both (content.md, "Derived content").
//
// Cited reference (content.md: irregular forms never from memory). English
// Wikipedia, CC BY-SA 4.0, read 2026-11-21:
// - "Japanese irregular verbs": する/来る table (しない, しよう, される,
//   させる, できる; 来ない, 来よう, 来られる, 来させる, 来られる / 来れる);
//   "Euphony": 行く → 行って, 問う/請う/恋う → 問うて (also listed with っ
//   below); "Polite verbs": -aru honorifics take -い- before ます
//   (くださいます, also くださります); 良い conjugates as よ- (よくない, よかった).
// - "Japanese conjugation (ren'yōkei base)", Gerund table: godan て-forms
//   by sound change (う/つ/る → って, む/ぶ/ぬ → んで, く → いて, ぐ → いで,
//   す → して); た-forms take "the exact same sound changes"; 問うて with
//   問って also listed.
// - "Japanese negative form conjugation (mizenkei base)": a-row + ない
//   (う → わ: 買わない). The regular negative of ある is あらない, "very
//   rarely used"; the source doesn't state the everyday form, so ある's
//   negatives are NOT drilled until a reviewer confirms them.
// - "Japanese passive form conjugation (mizenkei base)": a-row + れる,
//   ichidan + られる. "Japanese causative form conjugation (mizenkei
//   base)": a-row + せる, ichidan + させる.
// - "Japanese verb conjugation" bases table: potential e-row + る (godan),
//   (ら)れる for ichidan (ら-less form colloquial); volitional o-row + う.
// - "Japanese adjectives", i-adjective table: くない, かった, くなかった;
//   adverb く; て-form くて ("ren'yōkei base", Infinitive table).
// な-adjectives are left out: their copula forms weren't confirmed from the
// sources read.

export type ConjClass =
  | 'ichidan'
  | 'godan'
  | 'iku' // 行く: って/った
  | 'uSpecial' // 問う, 請う: うて/うた (also って/った)
  | 'aruHonorific' // くださる, いらっしゃる, …: -います
  | 'aru' // ある: no negative drilled (see above)
  | 'kuru'
  | 'suru'
  | 'adjI'
  | 'adjIi' // いい/よい

export type FormId =
  | 'polite'
  | 'negative'
  | 'past'
  | 'pastNegative'
  | 'te'
  | 'potential'
  | 'volitional'
  | 'passive'
  | 'causative'
  | 'adverb'

export const formLabels: Record<FormId, { label: string; example: string }> = {
  polite: { label: 'polite (〜ます)', example: '食べます' },
  negative: { label: 'negative (〜ない)', example: '食べない' },
  past: { label: 'past (〜た)', example: '食べた' },
  pastNegative: { label: 'past negative (〜なかった)', example: '食べなかった' },
  te: { label: 'て-form', example: '食べて' },
  potential: { label: 'potential (can do)', example: '食べられる' },
  volitional: { label: 'volitional (let’s)', example: '食べよう' },
  passive: { label: 'passive', example: '食べられる' },
  causative: { label: 'causative (make/let do)', example: '食べさせる' },
  adverb: { label: 'adverb (〜く)', example: '早く' },
}

const verbForms: FormId[] = ['polite', 'negative', 'past', 'pastNegative', 'te', 'potential', 'volitional', 'passive', 'causative']
const adjForms: FormId[] = ['negative', 'past', 'pastNegative', 'te', 'adverb']

export const formsFor = (cls: ConjClass): FormId[] =>
  cls === 'adjI' || cls === 'adjIi'
    ? adjForms
    : cls === 'aru'
      ? ['polite', 'past', 'te'] // negatives not confirmed by the source; others unusual
      : verbForms

// Godan endings by row: dictionary (u), a, i, e, o.
const rows: Record<string, [a: string, i: string, e: string, o: string]> = {
  う: ['わ', 'い', 'え', 'お'],
  く: ['か', 'き', 'け', 'こ'],
  ぐ: ['が', 'ぎ', 'げ', 'ご'],
  す: ['さ', 'し', 'せ', 'そ'],
  つ: ['た', 'ち', 'て', 'と'],
  ぬ: ['な', 'に', 'ね', 'の'],
  ぶ: ['ば', 'び', 'べ', 'ぼ'],
  む: ['ま', 'み', 'め', 'も'],
  る: ['ら', 'り', 'れ', 'ろ'],
}

// て-form ending by dictionary ending (Gerund table); た-form is the same with た/だ.
const teEnding: Record<string, string> = {
  う: 'って', つ: 'って', る: 'って', む: 'んで', ぶ: 'んで', ぬ: 'んで', く: 'いて', ぐ: 'いで', す: 'して',
}
const toTa = (te: string) => te.replace(/て$/, 'た').replace(/で$/, 'だ')

// Endings for one form, added to a stem that both spellings share.
type Endings = { stem: number; add: string[] } // drop `stem` characters, then add any of `add`

const godanEndings = (last: string, form: FormId, cls: ConjClass): Endings | null => {
  const row = rows[last]
  if (!row) return null
  const [a, i, e, o] = row
  const te = cls === 'iku' ? 'って' : teEnding[last]!
  const teForms = cls === 'uSpecial' ? ['うて', 'って'] : [te]
  switch (form) {
    case 'polite':
      return { stem: 1, add: cls === 'aruHonorific' ? ['います', 'ります'] : [`${i}ます`] }
    case 'negative':
      return { stem: 1, add: [`${a}ない`] }
    case 'pastNegative':
      return { stem: 1, add: [`${a}なかった`] }
    case 'te':
      return { stem: 1, add: teForms }
    case 'past':
      return { stem: 1, add: teForms.map(toTa) }
    case 'potential':
      return { stem: 1, add: [`${e}る`] }
    case 'volitional':
      return { stem: 1, add: [`${o}う`] }
    case 'passive':
      return { stem: 1, add: [`${a}れる`] }
    case 'causative':
      return { stem: 1, add: [`${a}せる`] }
    default:
      return null
  }
}

const ichidanEndings: Partial<Record<FormId, string[]>> = {
  polite: ['ます'],
  negative: ['ない'],
  past: ['た'],
  pastNegative: ['なかった'],
  te: ['て'],
  potential: ['られる', 'れる'], // ら-less form is colloquial (listed in the source)
  volitional: ['よう'],
  passive: ['られる'],
  causative: ['させる'],
}

const adjEndings: Partial<Record<FormId, string[]>> = {
  negative: ['くない'],
  past: ['かった'],
  pastNegative: ['くなかった'],
  te: ['くて'],
  adverb: ['く'],
}

// する and 来る: whole replacement of the last part (Irregular verbs table).
const suruForms: Partial<Record<FormId, string[]>> = {
  polite: ['します'],
  negative: ['しない'],
  past: ['した'],
  pastNegative: ['しなかった'],
  te: ['して'],
  potential: ['できる'],
  volitional: ['しよう'],
  passive: ['される'],
  causative: ['させる'],
}
// Reading of 来る's forms; the kanji 来 stays, its reading changes (こ/き/く).
const kuruForms: Partial<Record<FormId, string[]>> = {
  polite: ['きます'],
  negative: ['こない'],
  past: ['きた'],
  pastNegative: ['こなかった'],
  te: ['きて'],
  potential: ['こられる', 'これる'],
  volitional: ['こよう'],
  passive: ['こられる'],
  causative: ['こさせる'],
}

export type Conjugable = { writing: string; reading: string; cls: ConjClass }
export type Conjugated = { writings: string[]; readings: string[] } // every accepted form, standard first

const zip = (base: string, drop: number, adds: string[]) => adds.map((add) => base.slice(0, base.length - drop) + add)

export const conjugate = (word: Conjugable, form: FormId): Conjugated | null => {
  if (!formsFor(word.cls).includes(form)) return null
  const { writing, reading, cls } = word
  switch (cls) {
    case 'suru': {
      const add = suruForms[form]
      if (!add || !writing.endsWith('する') || !reading.endsWith('する')) return null
      return { writings: zip(writing, 2, add), readings: zip(reading, 2, add) }
    }
    case 'kuru': {
      const add = kuruForms[form]
      if (!add || !reading.endsWith('くる')) return null
      // 来る: 来 + the form without its first kana (こない → 来ない).
      const writings = writing.endsWith('来る') ? add.map((r) => `${writing.slice(0, -1)}${r.slice(1)}`) : zip(writing, 2, add)
      return { writings, readings: zip(reading, 2, add) }
    }
    case 'ichidan': {
      const add = ichidanEndings[form]
      if (!add || !writing.endsWith('る')) return null
      return { writings: zip(writing, 1, add), readings: zip(reading, 1, add) }
    }
    case 'adjI': {
      const add = adjEndings[form]
      if (!add || !writing.endsWith('い')) return null
      return { writings: zip(writing, 1, add), readings: zip(reading, 1, add) }
    }
    case 'adjIi': {
      // いい conjugates from よい: よくない, よかった (Irregular verbs; Adjectives).
      const add = adjEndings[form]
      if (!add) return null
      // Writing: 良い → 良 + くない; いい (kana) → よ + くない.
      const w = writing.endsWith('良い') ? writing.slice(0, -1) : `${writing.replace(/(いい|よい)$/, '')}よ`
      const r = `${reading.replace(/(いい|よい)$/, '')}よ`
      return { writings: add.map((a) => w + a), readings: add.map((a) => r + a) }
    }
    default: {
      const last = reading.slice(-1)
      if (writing.slice(-1) !== last) return null
      const e = godanEndings(last, form, cls)
      if (!e) return null
      return { writings: zip(writing, e.stem, e.add), readings: zip(reading, e.stem, e.add) }
    }
  }
}

// ---- From a dictionary entry ----

const godanPos = /^Godan verb with '(u|ku|gu|su|tsu|nu|bu|mu|ru)' ending$/

const classFromPos = (pos: string): ConjClass | null => {
  if (pos === 'Ichidan verb' || pos === 'Ichidan verb - kureru special class') return 'ichidan'
  if (godanPos.test(pos)) return 'godan'
  if (pos === 'Godan verb - Iku/Yuku special class') return 'iku'
  if (pos === "Godan verb with 'u' ending (special class)") return 'uSpecial'
  if (pos === 'Godan verb - -aru special class') return 'aruHonorific'
  if (pos === "Godan verb with 'ru' ending (irregular verb)") return 'aru'
  if (pos === 'Kuru verb - special class') return 'kuru'
  if (pos === 'suru verb - included') return 'suru'
  if (pos === 'adjective (keiyoushi)') return 'adjI'
  if (pos === 'adjective (keiyoushi) - yoi/ii class') return 'adjIi'
  return null
}

const nounSuru = 'noun or participle which takes the aux. verb suru'

// The word to drill for a dictionary entry (main writing and reading), or
// null if it doesn't conjugate in a way the drill covers. する nouns
// (勉強) are drilled as 勉強する.
export const conjugableFrom = (entry: VocabEntry): Conjugable | null => {
  const reading = entry.readings[0]?.kana
  if (!reading) return null
  const writing = entry.writings[0]?.text ?? reading
  for (const sense of entry.senses) {
    for (const pos of sense.partOfSpeech) {
      const cls = classFromPos(pos)
      if (cls) return { writing, reading, cls }
      if (pos === nounSuru) return { writing: `${writing}する`, reading: `${reading}する`, cls: 'suru' }
    }
  }
  return null
}
