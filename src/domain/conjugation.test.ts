import { describe, expect, it } from 'vitest'
import { type ConjClass, conjugableFrom, conjugate, type FormId, formsFor } from './conjugation'
import type { VocabEntry } from './types'

// Expected forms are the ones the cited reference lists (see the comment at
// the top of conjugation.ts); every listed variant must be accepted.
const c = (writing: string, reading: string, cls: ConjClass, form: FormId) => conjugate({ writing, reading, cls }, form)

describe('godan verbs', () => {
  it('follows the て/た sound changes by ending', () => {
    const cases: [string, string, string, string][] = [
      ['買う', 'かう', '買って', '買った'],
      ['待つ', 'まつ', '待って', '待った'],
      ['帰る', 'かえる', '帰って', '帰った'],
      ['読む', 'よむ', '読んで', '読んだ'],
      ['呼ぶ', 'よぶ', '呼んで', '呼んだ'],
      ['死ぬ', 'しぬ', '死んで', '死んだ'],
      ['書く', 'かく', '書いて', '書いた'],
      ['嗅ぐ', 'かぐ', '嗅いで', '嗅いだ'],
      ['貸す', 'かす', '貸して', '貸した'],
    ]
    for (const [w, r, te, ta] of cases) {
      expect(c(w, r, 'godan', 'te')!.writings).toEqual([te])
      expect(c(w, r, 'godan', 'past')!.writings).toEqual([ta])
    }
  })

  it('builds the other forms from the a/i/e/o rows (う → わ)', () => {
    expect(c('買う', 'かう', 'godan', 'negative')!.readings).toEqual(['かわない'])
    expect(c('読む', 'よむ', 'godan', 'polite')!.writings).toEqual(['読みます'])
    expect(c('読む', 'よむ', 'godan', 'potential')!.writings).toEqual(['読める'])
    expect(c('読む', 'よむ', 'godan', 'volitional')!.writings).toEqual(['読もう'])
    expect(c('読む', 'よむ', 'godan', 'passive')!.writings).toEqual(['読まれる'])
    expect(c('読む', 'よむ', 'godan', 'causative')!.writings).toEqual(['読ませる'])
    expect(c('書く', 'かく', 'godan', 'pastNegative')!.writings).toEqual(['書かなかった'])
  })

  it('handles the listed exceptions', () => {
    expect(c('行く', 'いく', 'iku', 'te')!.writings).toEqual(['行って'])
    expect(c('行く', 'いく', 'iku', 'past')!.readings).toEqual(['いった'])
    expect(c('行く', 'いく', 'iku', 'negative')!.writings).toEqual(['行かない'])
    // 問うて is listed, with 問って as an alternative: both accepted.
    expect(c('問う', 'とう', 'uSpecial', 'te')!.readings).toEqual(['とうて', 'とって'])
    expect(c('くださる', 'くださる', 'aruHonorific', 'polite')!.readings).toEqual(['くださいます', 'くださります'])
    expect(c('いらっしゃる', 'いらっしゃる', 'aruHonorific', 'negative')!.readings).toEqual(['いらっしゃらない'])
  })

  it('never drills negatives of ある (not confirmed by the source)', () => {
    expect(formsFor('aru')).toEqual(['polite', 'past', 'te'])
    expect(c('ある', 'ある', 'aru', 'negative')).toBeNull()
    expect(c('ある', 'ある', 'aru', 'te')!.readings).toEqual(['あって'])
  })
})

describe('ichidan, する and 来る', () => {
  it('conjugates ichidan verbs, with the colloquial potential accepted', () => {
    expect(c('食べる', 'たべる', 'ichidan', 'polite')!.writings).toEqual(['食べます'])
    expect(c('見る', 'みる', 'ichidan', 'potential')!.readings).toEqual(['みられる', 'みれる'])
    expect(c('見る', 'みる', 'ichidan', 'passive')!.readings).toEqual(['みられる'])
    expect(c('食べる', 'たべる', 'ichidan', 'causative')!.writings).toEqual(['食べさせる'])
    expect(c('食べる', 'たべる', 'ichidan', 'volitional')!.writings).toEqual(['食べよう'])
  })

  it('する and する compounds', () => {
    expect(c('する', 'する', 'suru', 'potential')!.readings).toEqual(['できる'])
    expect(c('勉強する', 'べんきょうする', 'suru', 'passive')!.writings).toEqual(['勉強される'])
    expect(c('勉強する', 'べんきょうする', 'suru', 'volitional')!.readings).toEqual(['べんきょうしよう'])
  })

  it('来る keeps its kanji and changes its reading', () => {
    expect(c('来る', 'くる', 'kuru', 'negative')).toEqual({ writings: ['来ない'], readings: ['こない'] })
    expect(c('来る', 'くる', 'kuru', 'polite')).toEqual({ writings: ['来ます'], readings: ['きます'] })
    expect(c('来る', 'くる', 'kuru', 'potential')!.readings).toEqual(['こられる', 'これる'])
    expect(c('くる', 'くる', 'kuru', 'te')!.writings).toEqual(['きて'])
  })
})

describe('i-adjectives', () => {
  it('regular and いい/良い', () => {
    expect(c('高い', 'たかい', 'adjI', 'pastNegative')!.writings).toEqual(['高くなかった'])
    expect(c('高い', 'たかい', 'adjI', 'te')!.writings).toEqual(['高くて'])
    expect(c('いい', 'いい', 'adjIi', 'past')).toEqual({ writings: ['よかった'], readings: ['よかった'] })
    expect(c('良い', 'よい', 'adjIi', 'negative')).toEqual({ writings: ['良くない'], readings: ['よくない'] })
    expect(c('高い', 'たかい', 'adjI', 'polite')).toBeNull()
  })
})

describe('reading the class from JMdict', () => {
  const entry = (writing: string | null, reading: string, pos: string[]): VocabEntry => ({
    id: 'x', kind: 'vocab', writings: writing ? [{ text: writing, common: true }] : [], readings: [{ kana: reading }],
    senses: [{ glosses: ['x'], partOfSpeech: pos, register: [] }], kanjiIds: [], exampleIds: [],
    meta: { origin: 'openData', source: 'JMdict', license: 'CC BY-SA 4.0', sourceVersion: 'test', sourceUrl: '' },
  })
  it('maps JMdict part-of-speech texts to classes', () => {
    expect(conjugableFrom(entry('飲む', 'のむ', ["Godan verb with 'mu' ending", 'transitive verb']))).toEqual({ writing: '飲む', reading: 'のむ', cls: 'godan' })
    expect(conjugableFrom(entry('勉強', 'べんきょう', ['noun (common) (futsuumeishi)', 'noun or participle which takes the aux. verb suru']))).toEqual({ writing: '勉強する', reading: 'べんきょうする', cls: 'suru' })
    expect(conjugableFrom(entry('静か', 'しずか', ['adjectival nouns or quasi-adjectives (keiyodoshi)']))).toBeNull()
    expect(conjugableFrom(entry(null, 'いい', ['adjective (keiyoushi) - yoi/ii class']))!.cls).toBe('adjIi')
  })
})
