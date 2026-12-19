import { useCallback, useEffect, useState } from 'react'
import { deckFilter, deckLabel, isLearnerCardId, layoutOf, layoutProblems, type StudyItem } from '../domain/decks'
import type { AnswerMode, CardLayout, Deck, FieldRole, LearnerCard, Skill } from '../domain/types'
import { deleteCard, deleteDeck, getCards, removeFromDeck, saveCard } from '../storage/deckStore'
import { loadDueReviews, saveDeck } from '../storage/learnerStore'
import { toCsv } from '../domain/csv'
import { appDb, localLearnerId, newId, scheduler } from './appDb'
import { downloadText } from './download'
import { computeStats, type Stats } from '../domain/stats'
import { StatsPanel } from './StatsPanel'
import { loadStudyItems } from './studyItems'
import { EmptyState } from './EmptyState'

const skillInfo: { skill: Skill; label: string; detail: string }[] = [
  { skill: 'meaning', label: 'Meaning', detail: 'see the Japanese, recall the meaning' },
  { skill: 'reading', label: 'Reading', detail: 'see the kanji, recall the reading' },
  { skill: 'listening', label: 'Listening', detail: 'hear it (synthetic voice), recall the meaning' },
  { skill: 'production', label: 'Production', detail: 'see the meaning, recall the Japanese' },
]

const answerModes: { mode: AnswerMode; label: string; detail: string }[] = [
  { mode: 'flip', label: 'Flip', detail: 'show the answer and grade yourself' },
  { mode: 'choice', label: 'Multiple choice', detail: 'pick from 4; options look, sound or mean something similar' },
  { mode: 'typed', label: 'Type it', detail: 'romaji turns into kana for Japanese answers' },
  { mode: 'auto', label: 'Automatic', detail: 'multiple choice while new, typing once you know it' },
  { mode: 'write', label: 'Write it', detail: '“say it in Japanese” cards: write the word with pen or finger; others are typed' },
  { mode: 'mixed', label: 'Mixed', detail: 'each card gets multiple choice, typing or (for “say it in Japanese”) writing' },
]

const roleLabels: Record<FieldRole, string> = { japanese: 'Japanese', reading: 'Reading', meaning: 'Meaning' }

type Side = 'front' | 'back' | 'hidden'
const sideOf = (layout: CardLayout, name: string): Side =>
  layout.front.includes(name) ? 'front' : layout.back.includes(name) ? 'back' : 'hidden'

// ---- Card form (add or edit one of the learner's own cards) ----

const CardForm = ({
  layout,
  card,
  onSave,
  onCancel,
}: {
  layout: CardLayout
  card?: LearnerCard
  onSave: (fields: Record<string, string>) => Promise<void>
  onCancel?: () => void
}) => {
  const [values, setValues] = useState<Record<string, string>>(card?.fields ?? {})
  const empty = layout.fields.every((f) => !values[f.name]?.trim())
  return (
    <form
      className="card-form"
      onSubmit={async (e) => {
        e.preventDefault()
        if (empty) return
        await onSave(values)
        if (!card) setValues({})
      }}
    >
      {layout.fields.map((f) => (
        <label key={f.name}>
          <span className="field-name">{f.name}</span>
          <input
            value={values[f.name] ?? ''}
            onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
            lang={f.role === 'japanese' || f.role === 'reading' ? 'ja' : undefined}
          />
        </label>
      ))}
      <div className="row">
        <button type="submit" disabled={empty}>{card ? 'Save changes' : 'Add card'}</button>
        {onCancel && <button type="button" className="secondary" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  )
}

// ---- Layout editor ----

const LayoutEditor = ({
  layout,
  canRename,
  onSave,
}: {
  layout: CardLayout
  canRename: boolean
  onSave: (layout: CardLayout) => Promise<void>
}) => {
  const [draft, setDraft] = useState(layout)
  const [originalNames] = useState(() => new Set(layout.fields.map((f) => f.name)))
  const problems = layoutProblems(draft)

  const update = (i: number, change: { name?: string; role?: FieldRole | ''; side?: Side }) =>
    setDraft((d) => {
      const old = d.fields[i]!
      const name = change.name ?? old.name
      const role = change.role === undefined ? old.role : change.role || undefined
      const fields = d.fields.map((f, j) => (j === i ? { name, ...(role && { role }) } : f))
      const side = change.side ?? sideOf(d, old.name)
      const without = (list: string[]) => list.filter((n) => n !== old.name)
      return {
        fields,
        front: side === 'front' ? [...without(d.front), name] : without(d.front),
        back: side === 'back' ? [...without(d.back), name] : without(d.back),
      }
    })

  return (
    <div className="layout-editor">
      {draft.fields.map((f, i) => {
        const locked = !canRename && originalNames.has(f.name)
        return (
          <div key={i} className="layout-row">
            <input
              aria-label="Field name"
              value={f.name}
              disabled={locked}
              onChange={(e) => update(i, { name: e.target.value })}
            />
            <select aria-label="Side" value={sideOf(draft, f.name)} onChange={(e) => update(i, { side: e.target.value as Side })}>
              <option value="front">Front</option>
              <option value="back">Back</option>
              <option value="hidden">Not shown</option>
            </select>
            <select aria-label="Role" value={f.role ?? ''} onChange={(e) => update(i, { role: e.target.value as FieldRole | '' })}>
              <option value="">No role</option>
              {(Object.keys(roleLabels) as FieldRole[]).map((r) => (
                <option key={r} value={r}>{roleLabels[r]}</option>
              ))}
            </select>
          </div>
        )
      })}
      <p className="muted small-print">
        Roles tell quizzes which field is the Japanese, the reading and the meaning.
        {!canRename && ' Existing field names are fixed while the deck has cards of its own.'}
      </p>
      {problems.map((p) => (
        <p key={p} className="chip warning">{p}</p>
      ))}
      <div className="row">
        <button
          type="button"
          className="secondary"
          onClick={() => setDraft((d) => ({ ...d, fields: [...d.fields, { name: `Field ${d.fields.length + 1}` }], back: [...d.back, `Field ${d.fields.length + 1}`] }))}
        >
          Add field
        </button>
        <button type="button" disabled={problems.length > 0} onClick={() => void onSave(draft)}>
          Save card fields
        </button>
      </div>
    </div>
  )
}

// ---- Deck screen ----

export const DeckScreen = ({
  deckId,
  onBack,
  onStudy,
  onOpenEntry,
  onChanged,
}: {
  deckId: string
  onBack: () => void
  onStudy: (deck: Deck) => void
  onOpenEntry: (entryId: string) => void
  onChanged: () => void
}) => {
  const [deck, setDeck] = useState<Deck | null | undefined>(undefined)
  const [items, setItems] = useState<Map<string, StudyItem>>(new Map())
  const [cards, setCards] = useState<Map<string, LearnerCard>>(new Map())
  const [due, setDue] = useState(0)
  const [stats, setStats] = useState<Stats | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [renaming, setRenaming] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [showLayout, setShowLayout] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [stopReviewing, setStopReviewing] = useState(false)

  const load = useCallback(async () => {
    const d = await appDb.decks.get(deckId)
    setDeck(d ?? null)
    if (!d) return
    setItems(await loadStudyItems(d.itemIds))
    setCards(await getCards(appDb, d.itemIds.filter(isLearnerCardId)))
    setDue((await loadDueReviews(appDb, localLearnerId, new Date(), deckFilter(d))).length)
    const [states, logs] = await Promise.all([
      appDb.reviewStates.where('learnerId').equals(localLearnerId).toArray(),
      appDb.reviewLogs.where('learnerId').equals(localLearnerId).toArray(),
    ])
    setStats(computeStats(states, logs, new Date(), deckFilter(d)))
  }, [deckId])

  useEffect(() => {
    void load()
  }, [load])

  if (deck === undefined) return <p className="muted">Loading…</p>
  if (deck === null) return <p>Deck not found. <button onClick={onBack}>Back</button></p>

  const layout = layoutOf(deck)
  const ownCards = [...cards.values()].filter((c) => c.homeDeckId === deck.id)
  const madeLabel = deckLabel(deck)

  const update = async (change: Partial<Deck>) => {
    await saveDeck(appDb, { ...deck, ...change }, scheduler, new Date())
    await load()
    onChanged()
  }

  const addCard = async (fields: Record<string, string>) => {
    const now = new Date()
    await saveCard(
      appDb,
      {
        id: `card-${newId()}`,
        kind: 'learnerCard',
        origin: 'learner',
        learnerId: localLearnerId,
        homeDeckId: deck.id,
        fields,
        tags: [],
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      scheduler,
      now,
    )
    await load()
    onChanged()
  }

  const editCard = async (card: LearnerCard, fields: Record<string, string>) => {
    const now = new Date()
    // Fields the learner retypes become the learner's own.
    const sources = Object.fromEntries(
      Object.entries(card.sources ?? {}).filter(([name]) => fields[name] === card.fields[name]),
    )
    await saveCard(appDb, { ...card, fields, sources, updatedAt: now.toISOString() }, scheduler, now)
    setEditing(null)
    await load()
  }

  return (
    <article>
      <button className="link" onClick={onBack}>← Back</button>

      <header className="deck-header">
        {renaming ? (
          <form
            className="row"
            onSubmit={async (e) => {
              e.preventDefault()
              if (!nameDraft.trim()) return
              await update({ name: nameDraft.trim() })
              setRenaming(false)
            }}
          >
            <input value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} aria-label="Deck name" />
            <button type="submit">Save</button>
          </form>
        ) : (
          <h2 className="small">
            {deck.name}{' '}
            <button className="link" onClick={() => { setNameDraft(deck.name); setRenaming(true) }}>Rename</button>
          </h2>
        )}
        {madeLabel && <p className="chip warning">{madeLabel}</p>}
      </header>

      <button className="wide" onClick={() => onStudy(deck)} disabled={due === 0}>
        {due > 0 ? `Study this deck (${due} due)` : 'Nothing due in this deck'}
      </button>

      {stats && <StatsPanel stats={stats} title="Deck progress" />}

      <section className="panel">
        <h3>What to practise</h3>
        <div className="skill-options">
          {skillInfo.map(({ skill, label, detail }) => (
            <label key={skill} className="check">
              <input
                type="checkbox"
                checked={deck.skills.includes(skill)}
                disabled={deck.skills.length === 1 && deck.skills.includes(skill)}
                onChange={(e) =>
                  void update({
                    skills: e.target.checked ? [...deck.skills, skill] : deck.skills.filter((s) => s !== skill),
                  })
                }
              />
              <span>
                <strong>{label}</strong> <span className="muted">· {detail}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="muted small-print">
          Each item is one item everywhere: a word in several decks shares one review history.
        </p>
        <h3 style={{ marginTop: 16 }}>How to answer</h3>
        <div className="skill-options">
          {answerModes.map(({ mode, label, detail }) => (
            <label key={mode} className="check">
              <input
                type="radio"
                name="answer-mode"
                checked={(deck.answerMode ?? 'flip') === mode}
                onChange={() => void update({ answerMode: mode })}
              />
              <span>
                <strong>{label}</strong> <span className="muted">· {detail}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="muted small-print">
          Answers are checked for you and graded: wrong = Again, right = Good, right but slow = Hard. Cards that
          can't be asked this way (e.g. no reading for a reading question) fall back to flip.
        </p>
      </section>

      <section>
        <h3>In this deck ({deck.itemIds.length})</h3>
        {deck.itemIds.length === 0 && (
          <EmptyState glyph="学" title="This deck is empty">
            <p>Add cards below, or use “Add to deck” on any dictionary word.</p>
          </EmptyState>
        )}
        <ul className="deck-items">
          {deck.itemIds.map((id) => {
            const item = items.get(id)
            const card = cards.get(id)
            if (editing === id && card) {
              return (
                <li key={id} className="panel">
                  <CardForm
                    layout={layout}
                    card={card}
                    onSave={(fields) => editCard(card, fields)}
                    onCancel={() => setEditing(null)}
                  />
                </li>
              )
            }
            return (
              <li key={id} className="deck-item">
                <button
                  className="deck-item-main"
                  onClick={() => (card ? setEditing(id) : onOpenEntry(id))}
                  aria-label={card ? `Edit ${item?.japanese ?? 'card'}` : `Open ${item?.japanese ?? id}`}
                >
                  <span className="learn" lang="ja">{item?.japanese ?? item?.front[0]?.value ?? id}</span>
                  <span className="muted"> {item?.meaning ?? item?.back[0]?.value ?? ''}</span>
                  <span className="chip">{card ? 'your card' : 'dictionary'}</span>
                </button>
                {card && card.homeDeckId === deck.id ? (
                  <button className="link danger-link" onClick={async () => { await deleteCard(appDb, id); await load(); onChanged() }}>
                    Delete
                  </button>
                ) : (
                  <button className="link" onClick={async () => { await removeFromDeck(appDb, deck.id, id); await load(); onChanged() }}>
                    Remove
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <section className="panel">
        <h3>Add your own card</h3>
        <p className="muted small-print">For things not in the dictionary, like names from a game. Only you see these.</p>
        <CardForm layout={layout} onSave={addCard} />
        <button className="link" onClick={() => setShowLayout((v) => !v)}>
          {showLayout ? 'Hide card fields' : 'Change card fields…'}
        </button>
        {showLayout && (
          <LayoutEditor
            key={JSON.stringify(layout)}
            layout={layout}
            canRename={ownCards.length === 0}
            onSave={async (next) => {
              await update({ layout: next })
              setShowLayout(false)
            }}
          />
        )}
      </section>

      {ownCards.length > 0 && (
        <section className="panel">
          <h3>Export</h3>
          <p className="muted small-print">
            Your {ownCards.length} card{ownCards.length === 1 ? '' : 's'} in this deck as a CSV file (opens in any
            spreadsheet, imports into Anki). Dictionary words aren't included.
          </p>
          <button
            className="secondary"
            onClick={() => {
              const names = layout.fields.map((f) => f.name)
              const rows = [names, ...ownCards.map((c) => names.map((n) => c.fields[n] ?? ''))]
              downloadText(toCsv(rows), `${deck.name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'deck'}.csv`, 'text/csv')
            }}
          >
            Export cards as CSV
          </button>
        </section>
      )}

      <section className="panel">
        <h3>Delete deck</h3>
        {confirmDelete ? (
          <>
            <p>
              Deletes the deck and its {ownCards.length} card{ownCards.length === 1 ? '' : 's'} of your own, with their
              review history. Dictionary words stay in the dictionary.
            </p>
            <label className="check">
              <input type="checkbox" checked={stopReviewing} onChange={(e) => setStopReviewing(e.target.checked)} />
              <span>Also stop reviewing its dictionary words (unless saved or in another deck)</span>
            </label>
            <div className="row">
              <button
                className="danger"
                onClick={async () => {
                  await deleteDeck(appDb, deck.id, { stopReviewingWords: stopReviewing })
                  onChanged()
                  onBack()
                }}
              >
                Delete “{deck.name}”
              </button>
              <button className="secondary" onClick={() => setConfirmDelete(false)}>Cancel</button>
            </div>
          </>
        ) : (
          <button className="secondary" onClick={() => setConfirmDelete(true)}>Delete deck…</button>
        )}
      </section>
    </article>
  )
}
