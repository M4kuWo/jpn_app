import { contentLabel } from '../domain/contentLabel'
import type { ContentMeta } from '../domain/types'

// The one label every screen shows for where content comes from.
export const ContentBadge = ({ meta }: { meta: ContentMeta }) => {
  const { text, tone } = contentLabel(meta)
  return <p className={`chip ${tone === 'warning' ? 'warning' : tone === 'ok' ? 'ok' : 'info'}`}>{text}</p>
}
