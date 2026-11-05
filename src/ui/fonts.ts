// Self-hosted fonts (all SIL Open Font License), so the app works offline.
// Japanese fonts are large: each ships ~100 unicode-range pieces, and even the
// CSS that declares them is heavy. So only the UI font and the default
// learning font load at startup; the others load when chosen or previewed.
// The browser then downloads only the pieces holding characters on screen.
import '@fontsource/nunito/500.css'
import '@fontsource/nunito/700.css'
import '@fontsource/nunito/800.css'
import '@fontsource/klee-one/600.css'
import type { LearnFont } from '../domain/types'

export const learnFonts: {
  id: LearnFont
  label: string
  detail: string
  family: string
  weight: number // the one weight we load; using it avoids faked bold
  load: () => Promise<unknown>
}[] = [
  {
    id: 'textbook',
    label: 'Textbook',
    detail: 'Klee One · handwriting-style strokes, best for learning',
    family: "'Klee One', serif",
    weight: 600,
    load: async () => undefined, // loaded at startup
  },
  {
    id: 'sans',
    label: 'Print sans',
    detail: 'Noto Sans JP · everyday screens and signs',
    family: "'Noto Sans JP', sans-serif",
    weight: 500,
    load: () => import('@fontsource/noto-sans-jp/500.css'),
  },
  {
    id: 'serif',
    label: 'Print serif',
    detail: 'Noto Serif JP · books and newspapers',
    family: "'Noto Serif JP', serif",
    weight: 500,
    load: () => import('@fontsource/noto-serif-jp/500.css'),
  },
  {
    id: 'rounded',
    label: 'Rounded',
    detail: 'M PLUS Rounded 1c · soft and friendly',
    family: "'M PLUS Rounded 1c', sans-serif",
    weight: 700,
    load: () => import('@fontsource/m-plus-rounded-1c/700.css'),
  },
  {
    id: 'handwritten',
    label: 'Handwritten',
    detail: 'Yomogi · casual handwriting',
    family: "'Yomogi', cursive",
    weight: 400,
    load: () => import('@fontsource/yomogi/400.css'),
  },
]

export const defaultLearnFont: LearnFont = 'textbook'

export const loadLearnFont = (id: LearnFont) => learnFonts.find((f) => f.id === id)?.load()

export const loadAllLearnFonts = () => Promise.all(learnFonts.map((f) => f.load()))
