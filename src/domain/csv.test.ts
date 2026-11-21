import { describe, expect, it } from 'vitest'
import { detectDelimiter, guessMapping, parseDelimited, toCsv } from './csv'

describe('parsing delimited text', () => {
  it('handles quotes, doubled quotes, commas and line breaks inside quotes', () => {
    const text = 'Japanese,Meaning\r\nピカチュウ,"Pikachu, electric mouse"\n"雷","thunder\nlightning"\n"say ""hi""",x\n'
    expect(parseDelimited(text)).toEqual([
      ['Japanese', 'Meaning'],
      ['ピカチュウ', 'Pikachu, electric mouse'],
      ['雷', 'thunder\nlightning'],
      ['say "hi"', 'x'],
    ])
  })

  it('reads tab-separated text and skips Anki comment lines and blank lines', () => {
    const text = '#separator:tab\n#html:false\n犬\tdog\n\n猫\tcat'
    expect(detectDelimiter(text.split('\n').slice(2).join('\n'))).toBe('\t')
    expect(parseDelimited(text, '\t')).toEqual([
      ['犬', 'dog'],
      ['猫', 'cat'],
    ])
  })

  it('detects semicolons from European spreadsheet exports, and strips a BOM', () => {
    expect(detectDelimiter('a;b;c')).toBe(';')
    expect(parseDelimited('﻿a;b', ';')).toEqual([['a', 'b']])
  })

  it('keeps empty fields', () => {
    expect(parseDelimited('a,,c')).toEqual([['a', '', 'c']])
  })
})

describe('writing CSV', () => {
  it('round-trips through the parser', () => {
    const rows = [['Japanese', 'Meaning'], ['雷', 'thunder, lightning'], ['x', 'line\nbreak "quoted"']]
    expect(parseDelimited(toCsv(rows))).toEqual(rows)
  })
})

describe('guessing columns', () => {
  it('matches header names to fields, ignoring case', () => {
    expect(guessMapping(['japanese', 'English', 'Meaning'], ['Japanese', 'Reading', 'Meaning'])).toEqual([
      'Japanese',
      null,
      'Meaning',
    ])
  })
})
