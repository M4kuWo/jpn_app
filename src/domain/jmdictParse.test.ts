import { describe, expect, it } from 'vitest'
import { contentLabel } from './contentLabel'
import { type DictionaryMeta, toVocabEntry } from './jmdict'
import { parseJmdict } from './jmdictParse'
import sampleXml from './fixtures/jmdict-sample.xml?raw'
const parsed = parseJmdict(sampleXml)
const meta: DictionaryMeta = {
  source: 'JMdict',
  version: parsed.version,
  license: 'CC BY-SA 4.0',
  copyright: '© James William Breen and the Electronic Dictionary Research and Development Group',
  sourceUrl: 'https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project',
  licenseUrl: 'https://www.edrdg.org/edrdg/licence.html',
  entryCount: parsed.entries.length,
  chunks: [],
  tagTexts: parsed.tagTexts,
}
const entry = (seq: number) => toVocabEntry(parsed.entries.find((e) => e.i === seq)!, meta)

describe('JMdict parsing (real excerpt)', () => {
  it('reads the version and tag descriptions from the file itself', () => {
    expect(parsed.version).toBe('2026-11-20')
    expect(parsed.tagTexts.uk).toBe('word usually written using kana alone')
    expect(parsed.entries.map((e) => e.i)).toEqual([1371260, 1003820, 1196510, 1000520, 1161700])
  })

  it('水: writings, readings, senses and frequency rank', () => {
    const mizu = entry(1371260)
    expect(mizu.id).toBe('jmdict-1371260')
    expect(mizu.writings).toEqual([{ text: '水', common: true }])
    expect(mizu.readings).toEqual([{ kana: 'みず', common: true }])
    expect(mizu.senses).toHaveLength(5)
    expect(mizu.senses[0]).toMatchObject({
      glosses: ['water (esp. cool or cold)'],
      partOfSpeech: ['noun (common) (futsuumeishi)'],
      seeAlso: ['湯・ゆ・1'],
    })
    expect(mizu.senses[3]!.sourceTags).toEqual([{ kind: 'field', code: 'sumo', text: 'sumo' }])
    expect(mizu.frequencyRank).toBe(1) // nf01
  })

  it('reading restrictions and "not a reading of the kanji"', () => {
    const r = entry(1003820).readings
    expect(r.find((x) => x.kana === 'クチナシ')!.appliesTo).toEqual([])
    expect(r.find((x) => x.kana === 'しし')).toMatchObject({
      appliesTo: ['梔子', '巵子'],
      info: ['out-dated or obsolete kana usage'],
    })
    expect(r.find((x) => x.kana === 'くちなし')!.appliesTo).toBeUndefined()
    expect(entry(1003820).frequencyRank).toBe(100) // no priority tags
  })

  it('keeps sense restrictions, notes and cross-references as published', () => {
    const [haze, dimness] = entry(1196510).senses
    expect(haze).toMatchObject({ appliesTo: ['霞'], seeAlso: ['霧・1'] })
    expect(dimness!.sourceNote).toBe('esp. 翳み,翳')
  })

  it('JMdict tags go to sourceTags, never to our register labels', () => {
    const ara = entry(1000520)
    expect(ara.senses[0]!.register).toEqual([])
    expect(ara.senses[0]!.sourceTags).toEqual([{ kind: 'misc', code: 'fem', text: 'female term or language' }])
  })

  it('marks literal glosses', () => {
    expect(entry(1161700).senses[0]!.glosses).toContain('(literally) one lifetime, one meeting')
  })

  it('a sense without part of speech inherits the previous one', () => {
    // 霞's second sense has its own <pos>; build a case by dropping it.
    const xml = sampleXml.replace('<sense>\n<pos>&n;</pos>\n<misc>&uk;</misc>\n<s_inf>', '<sense>\n<misc>&uk;</misc>\n<s_inf>')
    const dimness = parseJmdict(xml).entries.find((e) => e.i === 1196510)!.s[1]!
    expect(dimness.p).toEqual(['n'])
  })

  it('search keys use the same matching as the search box', () => {
    expect(parsed.entries.find((e) => e.i === 1371260)!.jk).toEqual(['水', 'みず'])
    expect(parsed.entries.find((e) => e.i === 1003820)!.jk).toContain('くちなし') // クチナシ folds into it
  })

  it('every entry is labelled as open data from JMdict', () => {
    expect(contentLabel(entry(1371260).meta).text).toBe('From JMdict (CC BY-SA 4.0), shown as published')
  })

  it('rejects files that are not JMdict', () => {
    expect(() => parseJmdict('<xml/>')).toThrow(/JMdict created/)
  })
})
