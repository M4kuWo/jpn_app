import { useCallback, useEffect, useState } from 'react'
import type { ItemContext } from '../domain/types'
import { contextsForItem, deleteContext } from '../storage/readingStore'
import { appDb, localLearnerId } from './appDb'

// Sentences the learner saved a word with (reading helper). They are the
// learner's own material, shown apart from dictionary content.

const Highlighted = ({ context }: { context: ItemContext }) => {
  const { sentence, highlight } = context
  return (
    <span className="context-sentence" lang="ja">
      {sentence.slice(0, highlight.start)}
      <mark>{sentence.slice(highlight.start, highlight.end)}</mark>
      {sentence.slice(highlight.end)}
    </span>
  )
}

// On a word's page: every sentence, each removable.
export const ContextSentences = ({ itemId }: { itemId: string }) => {
  const [contexts, setContexts] = useState<ItemContext[]>([])
  const reload = useCallback(async () => setContexts(await contextsForItem(appDb, localLearnerId, itemId)), [itemId])
  useEffect(() => {
    void reload()
  }, [reload])
  if (contexts.length === 0) return null
  return (
    <section className="panel personal">
      <h3>Your sentences</h3>
      <p className="muted">Where you met this word (saved from the reading helper). Only you see these.</p>
      <ul className="context-list">
        {contexts.map((c) => (
          <li key={c.id}>
            <Highlighted context={c} />
            <button
              className="link danger-link"
              aria-label="Remove this sentence"
              onClick={async () => {
                await deleteContext(appDb, c.id)
                await reload()
              }}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

// On the back of a review card: the latest sentence, as a reminder.
export const ContextReminder = ({ itemId }: { itemId: string }) => {
  const [latest, setLatest] = useState<ItemContext | null>(null)
  const [count, setCount] = useState(0)
  useEffect(() => {
    void contextsForItem(appDb, localLearnerId, itemId).then((all) => {
      setLatest(all[all.length - 1] ?? null)
      setCount(all.length)
    })
  }, [itemId])
  if (!latest) return null
  return (
    <div className="context-reminder">
      <span className="field-name">Your sentence{count > 1 ? ` (1 of ${count})` : ''}</span>
      <p><Highlighted context={latest} /></p>
    </div>
  )
}
