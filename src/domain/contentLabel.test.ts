import { describe, expect, it } from 'vitest'
import { contentLabel, sourceTagText } from './contentLabel'

describe('content labels per content kind', () => {
  it('open data names its source and licence and is never "checked"', () => {
    const label = contentLabel({
      origin: 'openData',
      source: 'JMdict',
      license: 'CC BY-SA 4.0',
      sourceVersion: '2026-11-20',
      sourceUrl: 'https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project',
    })
    expect(label.text).toBe('From JMdict (CC BY-SA 4.0), shown as published')
    expect(label.text).not.toMatch(/checked|reviewed/i)
    expect(label.tone).toBe('info')
  })

  it('authored placeholder and unreviewed content get a warning', () => {
    expect(contentLabel({ origin: 'authored', source: 'original', reviewStatus: 'placeholder' })).toEqual({
      text: 'Placeholder: not yet checked by a fluent speaker',
      tone: 'warning',
    })
    expect(contentLabel({ origin: 'authored', source: 'original', reviewStatus: 'unreviewed' }).text).toMatch(
      /^Unreviewed/,
    )
  })

  it('only reviewed content says it was checked', () => {
    expect(
      contentLabel({ origin: 'authored', source: 'original', reviewStatus: 'reviewed', reviewedBy: 'A. Reviewer' }),
    ).toEqual({ text: 'Checked by a fluent speaker (A. Reviewer)', tone: 'ok' })
  })
})

describe('source tag wording', () => {
  it('qualifies JMdict gender tags', () => {
    expect(sourceTagText({ kind: 'misc', code: 'fem', text: 'female term or language' }, 'JMdict')).toBe(
      'JMdict tags this as female speech; actual usage varies',
    )
  })

  it('shows other tags as the source words them', () => {
    expect(sourceTagText({ kind: 'misc', code: 'col', text: 'colloquial' }, 'JMdict')).toBe('colloquial')
  })
})
