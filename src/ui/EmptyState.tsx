import type { ReactNode } from 'react'

// One look for "nothing here yet" across the app: a large character, a short
// title, one or two lines on what fills this space, and at most a couple of
// next steps. The character is decoration (hidden from screen readers).

type Action = { label: string; onClick: () => void; secondary?: boolean }

export const EmptyState = ({
  glyph,
  title,
  children,
  actions = [],
  tone = 'calm',
}: {
  glyph: string
  title: string
  children?: ReactNode
  actions?: Action[]
  tone?: 'calm' | 'done' // done: a finished session, with a small celebration
}) => (
  <div className={`empty-state ${tone}`}>
    <span className="empty-glyph learn" lang="ja" aria-hidden="true">{glyph}</span>
    <h3>{title}</h3>
    {children && <div className="muted">{children}</div>}
    {actions.length > 0 && (
      <div className="row center">
        {actions.map((a) => (
          <button key={a.label} className={a.secondary ? 'secondary' : undefined} onClick={a.onClick}>
            {a.label}
          </button>
        ))}
      </div>
    )}
  </div>
)
