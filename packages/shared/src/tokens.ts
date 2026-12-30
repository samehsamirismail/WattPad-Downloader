/** Design tokens, named as in DESIGN sections 3 to 10. `pnpm tokens` writes them to the website's CSS. */
export const tokens = {
  color: {
    cloth: '#0B4F5C',
    'cloth-dark': '#083B45',
    'cloth-tint': '#DCECEE',
    ribbon: '#F5B82E',
    paper: '#FFFFFF',
    board: '#EDF2F2',
    line: '#D3DDDE',
    edge: '#728388',
    ink: '#17262B',
    'ink-soft': '#4A5C62',
    'on-cloth-soft': '#C5DDE1',
    error: '#A8261C',
    'error-bg': '#FBEAE8',
    success: '#2C6A34',
    'success-bg': '#E6F2E7',
    warning: '#7A4B00',
    'warning-bg': '#FFF3D6',
    scrim: '#17262B80',
  },
  space: { 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32, 7: 48, 8: 64, 9: 96 },
  width: { form: 480, reading: 680, list: 880, wide: 1200 },
  radius: { cover: 3, control: 6, overlay: 12 },
  /** size, line height, weight */
  text: {
    display: [40, 48, 600],
    'display-compact': [32, 40, 600],
    'title-1': [28, 36, 600],
    'title-1-compact': [24, 32, 600],
    'title-2': [22, 30, 600],
    'title-3': [18, 26, 600],
    body: [16, 24, 400],
    small: [14, 20, 400],
  },
  story: {
    title: [28, 36, 600],
    'title-compact': [24, 32, 600],
    item: [18, 26, 600],
    heading: [24, 34, 600],
    body: [19, 32, 400],
    'title-ar': [30, 46, 700],
    'title-compact-ar': [26, 40, 700],
    'item-ar': [20, 32, 700],
    'heading-ar': [26, 44, 700],
    'body-ar': [21, 38, 400],
  },
  motion: { fast: '120ms ease-out', base: '200ms ease-out', slow: '280ms ease-in-out' },
} as const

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
  add('border-line', '1px solid var(--color-line)')
  add('border-control', '1px solid var(--color-edge)')
  add('shadow-overlay', '0 8px 24px #17262B2E')
  return `/* Written by \`pnpm tokens\` from packages/shared/src/tokens.ts. Do not edit. */\n:root {\n${lines.join('\n')}\n}\n`
}
