import { describe, expect, it } from 'vitest'
import { counterPrompt, counters, normalizeReading, numberReadings } from './numbers'

// Expected readings are the cited reference's (see numbers.ts header).
const counter = (id: string) => counters.find((c) => c.id === id)!

describe('numbers', () => {
  it('reads single digits with the source alternatives', () => {
    expect(numberReadings(0)).toEqual(['ゼロ', 'れい'])
    expect(numberReadings(4)).toEqual(['よん', 'し'])
    expect(numberReadings(7)).toEqual(['なな', 'しち'])
    expect(numberReadings(9)).toEqual(['きゅう', 'く'])
  })

  it('applies the hundreds and thousands sound changes', () => {
    expect(numberReadings(300)[0]).toBe('さんびゃく')
    expect(numberReadings(600)[0]).toBe('ろっぴゃく')
    expect(numberReadings(800)[0]).toBe('はっぴゃく')
    expect(numberReadings(3000)[0]).toBe('さんぜん')
    expect(numberReadings(8000)[0]).toBe('はっせん')
    expect(numberReadings(100)).toEqual(['ひゃく', 'いっぴゃく'])
    expect(numberReadings(1500)).toEqual(['せんごひゃく', 'いっせんごひゃく'])
  })

  it('builds larger numbers', () => {
    expect(numberReadings(14)[0]).toBe('じゅうよん')
    expect(numberReadings(47)[0]).toBe('よんじゅうなな')
    expect(numberReadings(10000)[0]).toBe('いちまん')
    expect(numberReadings(36_829)[0]).toBe('さんまんろくせんはっぴゃくにじゅうきゅう')
    expect(() => numberReadings(-1)).toThrow()
  })
})

describe('counters', () => {
  it('uses the listed exceptions, regular readings otherwise', () => {
    expect(counter('nin').readings(1)).toEqual(['ひとり'])
    expect(counter('nin').readings(4)).toEqual(['よにん'])
    expect(counter('nin').readings(5)).toEqual(['ごにん'])
    expect(counter('ji').readings(4)).toEqual(['よじ'])
    expect(counter('ji').readings(9)).toEqual(['くじ'])
    expect(counter('ji').readings(11)).toEqual(['じゅういちじ'])
    expect(counter('gatsu').readings(7)).toEqual(['しちがつ'])
    expect(counter('nichi').readings(1)).toEqual(['ついたち'])
    expect(counter('nichi').readings(20)).toEqual(['はつか'])
    expect(counter('nichi').readings(24)).toEqual(['にじゅうよっか'])
    expect(counter('nichi').readings(31)).toEqual(['さんじゅういちにち'])
    expect(counter('fun').readings(10)).toEqual(['じっぷん', 'じゅっぷん'])
    expect(counter('fun').readings(5)).toEqual(['ごふん'])
    expect(counter('sai').readings(20)).toEqual(['はたち'])
    expect(counter('tsu').readings(10)).toEqual(['とお'])
  })

  it('leaves out numbers the source does not confirm', () => {
    expect(counter('nin').numbers).not.toContain(7)
    expect(counter('fun').numbers).not.toContain(7)
    expect(counter('fun').numbers).not.toContain(9)
  })

  it('writes prompts and normalises typed answers', () => {
    expect(counterPrompt(counter('ji'), 3)).toBe('3時')
    expect(normalizeReading(' ゼロ ')).toBe('ぜろ')
  })
})
