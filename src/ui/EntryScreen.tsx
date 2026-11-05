import { useCallback, useEffect, useState } from 'react'
import { findEntry } from '../content/placeholderDictionary'
import type { LearnerNote, SavedItem } from '../domain/types'
import { getNotesForItem, putNote, saveItem } from '../storage/learnerStore'
import { appDb, localLearnerId, newId, scheduler } from './appDb'

type Props = { entryId: string; onBack: () => void; onSaved: () => void }

const parseTags = (text: string) =>
  text.split(',').map((t) => t.trim()).filter(Boolean)

export const EntryScreen = ({ entryId, onBack, onSaved }: Props) => {
  const entry = findEntry(entryId)
  const [saved, setSaved] = useState<SavedItem | undefined>()
  const [notes, setNotes] = useState<LearnerNote[]>([])
  const [tagText, setTagText] = useState('')
  const [noteText, setNoteText] = useState('')
  const [noteKind, setNoteKind] = useState<LearnerNote['kind']>('note')

  const reload = useCallback(async () => {
    setSaved(await appDb.savedItems.get([localLearnerId, entryId]))
    setNotes(await getNotesForItem(appDb, localLearnerId, entryId))
  }, [entryId])

  useEffect(() => {
    void reload()
  }, [reload])

  if (!entry) return <p>Entry not found. <button onClick={onBack}>Back</button></p>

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
      <button className="link" onClick={onBack}>← Search</button>

      <header className="entry-header">
        <h2 className="learn" lang="ja">{entry.writings.map((w) => w.text).join('・')}</h2>
        {/* Kana-only words (コーヒー) don't need their reading repeated. */}
        {entry.readings.some((r) => !entry.writings.some((w) => w.text === r.kana)) && (
          <p className="reading" lang="ja">{entry.readings.map((r) => r.kana).join('・')}</p>
        )}
        {entry.meta.reviewStatus !== 'reviewed' && (
          <p className="chip warning">
            {entry.meta.reviewStatus === 'placeholder' ? 'Placeholder' : 'Unreviewed'}: not yet
            checked by a fluent speaker
          </p>
        )}
      </header>

      <ol className="senses">
        {entry.senses.map((sense, i) => (
          <li key={i}>
            <p className="gloss">{sense.glosses.join('; ')}</p>
            <p className="muted">
              {sense.partOfSpeech.join(', ')}
              {sense.register.map((r) => <span key={r} className="chip">{r}</span>)}
            </p>
            {sense.usageNote && <p className="usage">{sense.usageNote}</p>}
          </li>
        ))}
      </ol>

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
    </article>
  )
}
