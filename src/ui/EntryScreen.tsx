import { useCallback, useEffect, useState } from 'react'
import { sourceTagText } from '../domain/contentLabel'
import { kanjiIn } from '../domain/kanjidic'
import type { Deck, Kanji, LearnerNote, SavedItem, VocabEntry } from '../domain/types'
import { addToDeck, listDecks } from '../storage/deckStore'
import { getNotesForItem, putNote, saveItem } from '../storage/learnerStore'
import { appDb, localLearnerId, newId, scheduler } from './appDb'
import { ContentBadge } from './ContentBadge'
import { ContextSentences } from './ContextSentences'
import { findEntry, findKanjiList, useDictionaryState } from './dictionary'
import { DictionaryCredit } from './DictionaryCredit'

type Props = {
  entryId: string
  onBack: () => void
  onSaved: () => void
  onOpenKanji: (char: string) => void
}

const parseTags = (text: string) =>
  text.split(',').map((t) => t.trim()).filter(Boolean)

// "しし (only for 梔子, 巵子)", "クチナシ (not a reading of the kanji)"
const readingNote = (appliesTo: string[] | undefined) => {
  if (!appliesTo) return null
  if (appliesTo.length === 0) return 'not a reading of the kanji'
  return `only for ${appliesTo.join(', ')}`
}

export const EntryScreen = ({ entryId, onBack, onSaved, onOpenKanji }: Props) => {
  const dictState = useDictionaryState()
  const [entry, setEntry] = useState<VocabEntry | null | undefined>(undefined) // undefined = loading
  const [kanji, setKanji] = useState<Kanji[]>([])
  const [decks, setDecks] = useState<Deck[]>([])
  const [deckChoice, setDeckChoice] = useState('')
  const [saved, setSaved] = useState<SavedItem | undefined>()
  const [notes, setNotes] = useState<LearnerNote[]>([])
  const [tagText, setTagText] = useState('')
  const [noteText, setNoteText] = useState('')
  const [noteKind, setNoteKind] = useState<LearnerNote['kind']>('note')

  const reload = useCallback(async () => {
    setSaved(await appDb.savedItems.get([localLearnerId, entryId]))
    setNotes(await getNotesForItem(appDb, localLearnerId, entryId))
    const all = await listDecks(appDb, localLearnerId)
    setDecks(all)
    setDeckChoice((c) => c || all.find((d) => !d.itemIds.includes(entryId))?.id || '')
  }, [entryId])

  useEffect(() => {
    void reload()
  }, [reload])

  useEffect(() => {
    void findEntry(entryId).then(async (e) => {
      setEntry(e ?? null)
      // Kanji of the main writing, in order: 食べ物 → 食, 物.
      setKanji(e ? await findKanjiList(kanjiIn(e.writings[0]?.text ?? '')) : [])
    })
  }, [entryId])

  if (entry === undefined) return <p className="muted">Loading…</p>
  if (entry === null) return <p>Entry not found. <button onClick={onBack}>Back</button></p>

  const otherReadings =
    entry.writings.length === 0
      ? entry.readings.slice(1)
      : entry.readings.some((r) => !entry.writings.some((w) => w.text === r.kana))
        ? entry.readings
        : []

  const handleSave = async () => {
    const now = new Date()
    await saveItem(
      appDb,
      {
        learnerId: localLearnerId,
        itemId: entry.id,
        savedAt: now.toISOString(),
        tags: parseTags(tagText),
        sourceContext: { type: 'dictionary', refId: 'dictionary-search' },
      },
      scheduler,
      now,
    )
    setTagText('')
    await reload()
    onSaved()
  }

  const handleAddNote = async () => {
    if (!noteText.trim()) return
    await putNote(appDb, {
      id: newId(),
      learnerId: localLearnerId,
      itemId: entry.id,
      kind: noteKind,
      text: noteText.trim(),
      updatedAt: new Date().toISOString(),
    })
    setNoteText('')
    await reload()
  }

  return (
    <article>
      <button className="link" onClick={onBack}>← Back</button>

      <header className="entry-header">
        <h2 className="learn" lang="ja">
          {(entry.writings.length ? entry.writings.map((w) => w.text) : [entry.readings[0]?.kana]).join('・')}
        </h2>
        {/* Kana-only words (あら, コーヒー) don't repeat the heading as a reading. */}
        {otherReadings.length > 0 && (
            <ul className="forms">
              {otherReadings.map((r, i) => (
                <li key={r.kana}>
                  {entry.writings.length === 0 && i === 0 && <span className="muted">Also written: </span>}
                  <span className="reading" lang="ja">{r.kana}</span>
                  {readingNote(r.appliesTo) && <span className="muted"> · {readingNote(r.appliesTo)}</span>}
                  {r.info?.map((i) => <span key={i} className="muted"> · {i}</span>)}
                </li>
              ))}
            </ul>
          )}
        {entry.writings.some((w) => w.info) && (
          <ul className="forms">
            {entry.writings.filter((w) => w.info).map((w) => (
              <li key={w.text} className="muted">
                <span lang="ja">{w.text}</span>: {w.info!.join(', ')}
              </li>
            ))}
          </ul>
        )}
        <ContentBadge meta={entry.meta} />
      </header>

      <ol className="senses">
        {entry.senses.map((sense, i) => (
          <li key={i}>
            <p className="gloss">{sense.glosses.join('; ')}</p>
            {sense.appliesTo && (
              <p className="muted">
                Only for <span lang="ja">{sense.appliesTo.join(', ')}</span>
              </p>
            )}
            <p className="muted">
              {sense.partOfSpeech.join(', ')}
              {sense.register.map((r) => <span key={r} className="chip">{r}</span>)}
            </p>
            {sense.usageNote && <p className="usage">{sense.usageNote}</p>}
            {(sense.sourceTags?.length || sense.sourceNote || sense.seeAlso?.length) && (
              <div className="source-tags">
                <span className="source-label">Dictionary tags ({entry.meta.source})</span>
                {sense.sourceTags?.map((tag) => (
                  <span key={`${tag.kind}-${tag.code}`} className="chip">{sourceTagText(tag, entry.meta.source)}</span>
                ))}
                {sense.sourceNote && <span className="source-note">{sense.sourceNote}</span>}
                {sense.seeAlso && sense.seeAlso.length > 0 && (
                  <span className="source-note">
                    See also: <span lang="ja">{sense.seeAlso.join(', ')}</span>
                  </span>
                )}
              </div>
            )}
          </li>
        ))}
      </ol>

      {kanji.length > 0 && (
        <section>
          <h3>Kanji in this word</h3>
          <div className="kanji-tiles">
            {kanji.map((k) => (
              <button key={k.id} className="kanji-tile" onClick={() => onOpenKanji(k.character)}>
                <span className="glyph learn" lang="ja">{k.character}</span>
                <span className="meaning">{k.meanings.slice(0, 2).join(', ')}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="panel">
        <h3>{saved ? 'Saved' : 'Save this word'}</h3>
        {saved && (
          <p className="muted">
            In your review queue.{' '}
            {saved.tags.length > 0 && <>Tags: {saved.tags.map((t) => <span key={t} className="chip">{t}</span>)}</>}
          </p>
        )}
        <div className="row">
          <input
            value={tagText}
            onChange={(e) => setTagText(e.target.value)}
            placeholder="Tags, comma separated (optional)"
          />
          <button onClick={handleSave}>{saved ? 'Add tags' : 'Save'}</button>
        </div>
      </section>

      {decks.length > 0 && (
        <section className="panel">
          <h3>Decks</h3>
          {decks.some((d) => d.itemIds.includes(entry.id)) && (
            <p className="muted">
              In:{' '}
              {decks.filter((d) => d.itemIds.includes(entry.id)).map((d) => <span key={d.id} className="chip">{d.name}</span>)}
            </p>
          )}
          {decks.some((d) => !d.itemIds.includes(entry.id)) && (
            <div className="row">
              <select value={deckChoice} onChange={(e) => setDeckChoice(e.target.value)} aria-label="Deck">
                {decks.filter((d) => !d.itemIds.includes(entry.id)).map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
              <button
                disabled={!deckChoice}
                onClick={async () => {
                  await addToDeck(appDb, deckChoice, [entry.id], scheduler, new Date())
                  setDeckChoice('')
                  await reload()
                  onSaved()
                }}
              >
                Add to deck
              </button>
            </div>
          )}
        </section>
      )}

      <ContextSentences itemId={entry.id} />

      <section className="panel personal">
        <h3>Your notes</h3>
        <p className="muted">Personal memory aids. Only you see these; they are not dictionary facts.</p>
        <ul className="notes">
          {notes.map((note) => (
            <li key={note.id}>
              <span className="chip">{note.kind === 'mnemonic' ? 'Your mnemonic' : 'Your note'}</span>{' '}
              {note.text}
            </li>
          ))}
        </ul>
        <div className="row">
          <select value={noteKind} onChange={(e) => setNoteKind(e.target.value as LearnerNote['kind'])}>
            <option value="note">Note</option>
            <option value="mnemonic">Mnemonic</option>
          </select>
          <input
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            placeholder="Write a note or memory aid"
          />
          <button onClick={handleAddNote} disabled={!noteText.trim()}>Add</button>
        </div>
      </section>
      <DictionaryCredit state={dictState} kanji={kanji.length > 0} />
    </article>
  )
}
