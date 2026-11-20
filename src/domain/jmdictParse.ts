// Parses JMdict_e XML into the app's compact entries. Used at build time by
// scripts/build-dictionary.ts; here so it's type-checked and tested.
//
// Data is kept as published: glosses, tags and notes are not edited. The
// only presentation changes: tag codes are stored once with the source's
// own descriptions (from the file's DTD), and "literal"/"figurative" gloss
// types become a prefix on the gloss.

import { matchKey } from './dictionarySearch'
import type { CompactEntry } from './jmdict'

export type ParsedJmdict = {
  version: string
  tagTexts: Record<string, string>
  entries: CompactEntry[]
}

const xmlEntities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decode = (text: string) => text.replace(/&(amp|lt|gt|quot|apos);/g, (_, e: string) => xmlEntities[e]!)

const all = (block: string, tag: string) =>
  [...block.matchAll(new RegExp(`<${tag}(?: [^>]*)?>([^<]*)</${tag}>`, 'g'))].map((m) => m[1]!)

const glossesOf = (block: string) =>
  [...block.matchAll(/<gloss(?: g_type="(\w+)")?>([^<]*)<\/gloss>/g)].map(([, type, text]) => {
    const t = decode(text!)
    if (type === 'lit') return `(literally) ${t}`
    if (type === 'fig') return `(figuratively) ${t}`
    return t
  })

// Priority tags that JMdict documents as marking common words.
const commonTags = new Set(['ichi1', 'news1', 'spec1', 'spec2', 'gai1'])
const isCommon = (pri: string[]) => pri.some((p) => commonTags.has(p))

// Lower = more common: nf01..nf48 (frequency bands of 500 words) for common
// words, 49 for common words without a band, 100 for the rest.
export const rankOf = (pri: string[]) => {
  if (!isCommon(pri)) return 100
  const nf = pri.find((p) => /^nf\d\d$/.test(p))
  return nf ? Number(nf.slice(2)) : 49
}

export const parseJmdict = (xml: string): ParsedJmdict => {
  // <!-- JMdict created: 2026-11-20 -->
  const version = xml.match(/<!-- JMdict created: (\d{4}-\d{2}-\d{2}) -->/)?.[1]
  if (!version) throw new Error('No "JMdict created" date found; is this JMdict_e?')

  // Tag codes are XML entities defined in the file's own DTD:
  // <!ENTITY n "noun (common) (futsuumeishi)">
  const tagTexts: Record<string, string> = {}
  for (const m of xml.matchAll(/<!ENTITY ([\w-]+) "([^"]*)">/g)) tagTexts[m[1]!] = m[2]!

  // "&n;" → "n"
  const code = (text: string) => {
    const m = text.match(/^&([\w-]+);$/)
    if (!m || !(m[1]! in tagTexts)) throw new Error(`Unknown tag "${text}"`)
    return m[1]!
  }

  const entries: CompactEntry[] = []
  for (const [, block] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const id = Number(block!.match(/<ent_seq>(\d+)<\/ent_seq>/)![1])
    const pri: string[] = []

    const k = [...block!.matchAll(/<k_ele>([\s\S]*?)<\/k_ele>/g)].map(([, kb]): CompactEntry['k'][number] => {
      const kPri = all(kb!, 'ke_pri')
      pri.push(...kPri)
      const info = all(kb!, 'ke_inf').map(code)
      const text = decode(all(kb!, 'keb')[0]!)
      const common = isCommon(kPri) ? 1 : 0
      return info.length ? [text, common, info] : [text, common]
    })

    const r = [...block!.matchAll(/<r_ele>([\s\S]*?)<\/r_ele>/g)].map(([, rb]): CompactEntry['r'][number] => {
      const rPri = all(rb!, 're_pri')
      pri.push(...rPri)
      // re_nokanji: not a true reading of the kanji → applies to no writing.
      const appliesTo = /<re_nokanji\/>/.test(rb!) ? [] : all(rb!, 're_restr').map(decode)
      const info = all(rb!, 're_inf').map(code)
      const kana = decode(all(rb!, 'reb')[0]!)
      const common = isCommon(rPri) ? 1 : 0
      const restr = /<re_nokanji\/>/.test(rb!) || appliesTo.length ? appliesTo : null
      return info.length ? [kana, common, restr, info] : [kana, common, restr]
    })

    // A sense without <pos> uses the previous sense's (per the JMdict DTD).
    let lastPos: string[] = []
    const s = [...block!.matchAll(/<sense>([\s\S]*?)<\/sense>/g)].map(([, sb]) => {
      const pos = all(sb!, 'pos').map(code)
      if (pos.length) lastPos = pos
      const sense: CompactEntry['s'][number] = { p: lastPos, g: glossesOf(sb!) }
      const misc = all(sb!, 'misc').map(code)
      const field = all(sb!, 'field').map(code)
      const dial = all(sb!, 'dial').map(code)
      const note = all(sb!, 's_inf').map(decode).join('; ')
      const xref = all(sb!, 'xref').map(decode)
      const only = [...all(sb!, 'stagk'), ...all(sb!, 'stagr')].map(decode)
      if (misc.length) sense.m = misc
      if (field.length) sense.f = field
      if (dial.length) sense.d = dial
      if (note) sense.n = note
      if (xref.length) sense.x = xref
      if (only.length) sense.a = only
      return sense
    })

    const texts = [...k.map((w) => w[0]), ...r.map((rd) => rd[0])]
    entries.push({ i: id, k, r, s, rank: rankOf(pri), jk: [...new Set(texts.map(matchKey))] })
  }
  return { version, tagTexts, entries }
}
