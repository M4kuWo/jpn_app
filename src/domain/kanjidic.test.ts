import { describe, expect, it } from 'vitest'
import { contentLabel } from './contentLabel'
import sampleXml from './fixtures/kanjidic2-sample.xml?raw'
import { gradeLabel, kanjiIn, type KanjidicMeta, oldJlptLabel, parseKanjidic, toKanji } from './kanjidic'

const parsed = parseKanjidic(sampleXml)
const meta: KanjidicMeta = {
  source: 'KANJIDIC2',
  version: parsed.version,
  databaseVersion: parsed.databaseVersion,
  license: 'CC BY-SA 4.0',
  copyright: '© James William Breen and the Electronic Dictionary Research and Development Group',
  sourceUrl: 'https://www.edrdg.org/wiki/index.php/KANJIDIC_Project',
  licenseUrl: 'https://www.edrdg.org/edrdg/licence.html',
  count: parsed.kanji.length,
  file: 'kanjidic2.json',
}
const kanji = (c: string) => toKanji(parsed.kanji.find((k) => k.c === c)!, meta)

describe('KANJIDIC2 parsing (real excerpt)', () => {
  it('reads the header', () => {
    expect(parsed.version).toBe('2026-11-20')
    expect(parsed.databaseVersion).toBe('2026-324')
    expect(parsed.kanji.map((k) => k.c)).toEqual(['水', '食', '飴'])
  })

  it('水: readings, English meanings only, and school/frequency data', () => {
    expect(kanji('水')).toMatchObject({
      id: 'kanji-水',
      character: '水',
      onReadings: ['スイ'],
      kunReadings: ['みず', 'みず-'],
      meanings: ['water'],
      strokeCount: 4,
      grade: 1,
      frequencyRank: 223,
      oldJlptLevel: 4,
      radicalNumber: 85,
    })
    expect(kanji('水').nameReadings?.slice(0, 3)).toEqual(['うず', 'ずみ', 'つ'])
  })

  it('keeps okurigana markers as published', () => {
    expect(kanji('食').kunReadings).toContain('た.べる')
  })

  it('kanji outside school lists have no grade, frequency or JLPT level', () => {
    const ame = kanji('飴')
    expect(ame.meanings).toContain('candy')
    expect(ame.grade).toBeUndefined()
    expect(ame.frequencyRank).toBeUndefined()
    expect(ame.oldJlptLevel).toBeUndefined()
  })

  it('is labelled as open data from KANJIDIC2', () => {
    expect(contentLabel(kanji('水').meta).text).toBe('From KANJIDIC2 (CC BY-SA 4.0), shown as published')
  })

  it('rejects files that are not KANJIDIC2', () => {
    expect(() => parseKanjidic('<xml/>')).toThrow(/KANJIDIC2/)
  })
})

describe('kanji labels', () => {
  it('names the school lists', () => {
    expect(gradeLabel(1)).toMatch(/^Kyōiku kanji: taught in grade 1/)
    expect(gradeLabel(8)).toMatch(/^Jōyō kanji/)
    expect(gradeLabel(9)).toMatch(/^Jinmeiyō kanji/)
  })

  it('never presents the old JLPT level as an N-level', () => {
    const label = oldJlptLabel(4)
    expect(label).toMatch(/^Former JLPT level 4 \(old 4-level scale used until 2010/)
    expect(label).toMatch(/no official kanji lists for today's N5–N1/)
  })
})

describe('kanji in a word', () => {
  it('finds each kanji once, skipping kana and repeat marks', () => {
    expect(kanjiIn('食べ物')).toEqual(['食', '物'])
    expect(kanjiIn('人々')).toEqual(['人'])
    expect(kanjiIn('コーヒー')).toEqual([])
  })
})
