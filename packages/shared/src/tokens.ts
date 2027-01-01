/** Design tokens, named as in DESIGN sections 3 to 10. `pnpm tokens` writes them to the website's CSS. */
export const tokens = {
  color: {
    cloth: '#2243B6',
    'cloth-dark': '#172F86',
    'cloth-tint': '#E8EDFB',
    ribbon: '#FFC645',
    paper: '#FFFFFF',
    board: '#F3F5FA',
    line: '#DBE1EC',
    edge: '#717D97',
    ink: '#141B2D',
    'ink-soft': '#4B566C',
    'on-cloth-soft': '#D3DCF8',
    error: '#A8261C',
    'error-bg': '#FBEAE8',
    success: '#2C6A34',
    'success-bg': '#E6F2E7',
    warning: '#7A4B00',
    'warning-bg': '#FFF3D6',
    scrim: '#141B2D80',
    /** Apple asks for black on its sign-in button. */
    provider: '#000000',
  },
  space: { 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32, 7: 48, 8: 64, 9: 96 },
  width: { form: 480, reading: 680, list: 880, wide: 1200 },
  radius: { cover: 4, control: 10, overlay: 16, panel: 20 },
  /** size, line height, weight */
  text: {
    display: [60, 66, 600],
    'display-compact': [36, 42, 600],
    section: [42, 50, 600],
    'section-compact': [28, 36, 600],
    'title-1': [34, 42, 600],
    'title-1-compact': [28, 36, 600],
    'title-2': [22, 30, 600],
    'title-3': [18, 26, 600],
    body: [16, 24, 400],
    small: [14, 20, 400],
  },
  story: {
    cover: [44, 54, 600],
    title: [34, 44, 600],
    'title-compact': [26, 34, 600],
    item: [18, 26, 600],
    heading: [24, 34, 600],
    body: [19, 32, 400],
    'cover-ar': [46, 70, 700],
    'title-ar': [36, 54, 700],
    'title-compact-ar': [28, 42, 700],
    'item-ar': [20, 32, 700],
    'heading-ar': [26, 44, 700],
    'body-ar': [21, 38, 400],
  },
  motion: { fast: '120ms ease-out', base: '200ms ease-out', slow: '280ms ease-in-out' },
} as const

/** Book cloths for covers without an image: background, then lettering. */
export const BINDINGS = [
  ['#2243B6', '#FFFFFF'], ['#7B2340', '#FFFFFF'], ['#1C5B49', '#FFFFFF'], ['#FFC645', '#141B2D'], ['#233154', '#FFFFFF'], ['#A8431F', '#FFFFFF'],
] as const
/** A story keeps its cloth for good, on the screen and in the file. */
export const bindingOf = (storyId: string) => parseInt(storyId.slice(-4), 16) % BINDINGS.length || 0

export function tokensToCss(): string {
  const lines: string[] = []
  const add = (name: string, value: string) => lines.push(`  --${name}: ${value};`)
  for (const [k, v] of Object.entries(tokens.color)) add(`color-${k}`, v)
  for (const [k, v] of Object.entries(tokens.space)) add(`space-${k}`, `${v}px`)
  for (const [k, v] of Object.entries(tokens.width)) add(`width-${k}`, `${v}px`)
  for (const [k, v] of Object.entries(tokens.radius)) add(`radius-${k}`, `${v}px`)
  for (const [k, v] of Object.entries(tokens.motion)) add(`motion-${k}`, v)
  const type = (prefix: string, family: string, scale: Record<string, readonly [number, number, number]>) => {
    for (const [k, [size, line, weight]] of Object.entries(scale)) {
      add(`${prefix}-${k}`, `${weight} ${size / 16}rem/${line / 16}rem var(--font-${family})`)
    }
  }
  add('font-ui', "'Readex Pro', system-ui, sans-serif")
  add('font-story', "'Literata', 'Noto Naskh Arabic', Georgia, serif")
  type('text', 'ui', tokens.text)
  type('story', 'story', tokens.story)
  BINDINGS.forEach(([cloth, lettering], i) => { add(`binding-${i}`, cloth); add(`lettering-${i}`, lettering) })
  add('border-line', '1px solid var(--color-line)')
  add('border-control', '1px solid var(--color-edge)')
  add('shadow-overlay', '0 12px 32px #141B2D2E')
  add('shadow-book', '0 1px 2px #141B2D33, 0 10px 20px -8px #141B2D59')
  return `/* Written by \`pnpm tokens\` from packages/shared/src/tokens.ts. Do not edit. */\n:root {\n${lines.join('\n')}\n}\n`
}
