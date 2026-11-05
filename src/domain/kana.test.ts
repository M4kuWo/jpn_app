import { describe, expect, it } from 'vitest'
import { toKatakana, toRomaji } from 'wanakana'
import { allKana, basicChart, comboChart, dakutenChart, isAcceptedRomaji } from './kana'

const count = (rows: typeof basicChart) => rows.flatMap((r) => r.cells).filter(Boolean).length

describe('kana data', () => {
  it('has the standard set sizes', () => {
    expect(count(basicChart)).toBe(46)
    expect(count(dakutenChart)).toBe(25) // 20 dakuten + 5 handakuten
    expect(count(comboChart)).toBe(33) // 11 rows × ゃゅょ
  })

  it('every chart row has 5 cells (combos 3) for the grid layout', () => {
    for (const r of [...basicChart, ...dakutenChart]) expect(r.cells).toHaveLength(5)
    for (const r of comboChart) expect(r.cells).toHaveLength(3)
  })

  it('is labelled as rule-generated content', () => {
    for (const k of allKana) expect(k.origin).toBe('rule')
  })

  it('has unique ids and unique kana', () => {
    expect(new Set(allKana.map((k) => k.id)).size).toBe(allKana.length)
    expect(new Set(allKana.map((k) => k.hiragana)).size).toBe(allKana.length)
  })

  it('derives katakana that matches WanaKana for every kana', () => {
    for (const k of allKana) expect(k.katakana).toBe(toKatakana(k.hiragana))
  })

  it('display romaji matches WanaKana (modified Hepburn) for every kana', () => {
    for (const k of allKana) expect(k.romaji).toBe(toRomaji(k.hiragana))
  })

  it('accepts Hepburn, Kunrei-shiki and Nihon-shiki spellings', () => {
    const byKana = (h: string) => allKana.find((k) => k.hiragana === h)!
    expect(isAcceptedRomaji(byKana('し'), 'shi')).toBe(true)
    expect(isAcceptedRomaji(byKana('し'), 'si')).toBe(true)
    expect(isAcceptedRomaji(byKana('つ'), 'tu')).toBe(true)
    expect(isAcceptedRomaji(byKana('ふ'), 'HU ')).toBe(true)
    expect(isAcceptedRomaji(byKana('を'), 'o')).toBe(true)
    expect(isAcceptedRomaji(byKana('ぢ'), 'di')).toBe(true)
    expect(isAcceptedRomaji(byKana('しゃ'), 'sya')).toBe(true)
    expect(isAcceptedRomaji(byKana('じゃ'), 'jya')).toBe(true)
    expect(isAcceptedRomaji(byKana('し'), 'chi')).toBe(false)
  })
})
