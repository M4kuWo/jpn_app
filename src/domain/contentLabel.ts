// How the UI labels a piece of content, decided by its content kind
// (docs/conventions/content.md, "Content kinds"). One function so every
// screen says the same thing.

import type { ContentMeta, SourceTag } from './types'

export type ContentLabel = {
  text: string
  tone: 'info' | 'warning' | 'ok'
}

export const contentLabel = (meta: ContentMeta): ContentLabel => {
  switch (meta.origin) {
    case 'openData':
      // Shown as the source has it; never "reviewed by us".
      return { text: `From ${meta.source} (${meta.license}), shown as published`, tone: 'info' }
    case 'thirdParty':
      return { text: `From ${meta.source} (${meta.license})`, tone: 'info' }
    case 'learner':
      return { text: 'Your own content', tone: 'info' }
    case 'rule':
    case 'authored': {
      if (meta.reviewStatus === 'reviewed') {
        return { text: `Checked by a fluent speaker${meta.reviewedBy ? ` (${meta.reviewedBy})` : ''}`, tone: 'ok' }
      }
      if (meta.origin === 'rule') return { text: 'Generated from standard rules', tone: 'info' }
      const what = meta.reviewStatus === 'placeholder' ? 'Placeholder' : 'Unreviewed'
      return { text: `${what}: not yet checked by a fluent speaker`, tone: 'warning' }
    }
  }
}

// JMdict's gender tags get fixed qualifying wording (content.md): the tag is
// the dictionary's claim, not a rule about who may say it.
const genderTags: Record<string, string> = {
  male: 'male speech',
  fem: 'female speech',
}

export const sourceTagText = (tag: SourceTag, source: string): string => {
  const gendered = genderTags[tag.code]
  if (tag.kind === 'misc' && gendered) {
    return `${source} tags this as ${gendered}; actual usage varies`
  }
  return tag.text
}
