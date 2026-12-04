export type ThemeScheme = 'system' | 'light' | 'dark'

export type ThemeColors = {
  background: string
  surface: string
  text: string
  textMuted: string
  textSubtle: string
  primary: string
  action: string
  outline: string
  outlineSubtle: string
  success: string
  warning: string
  error: string
  info: string
}

export type Theme = {
  scheme: ThemeScheme
  font: { ui: string; body: string; mono: string }
  size: { md: number; lg: number; lh: number; block: number; width: number }
  light: ThemeColors
  dark: ThemeColors
}

const COLOR_KEYS: (keyof ThemeColors)[] = [
  'background',
  'surface',
  'text',
  'textMuted',
  'textSubtle',
  'primary',
  'action',
  'outline',
  'outlineSubtle',
  'success',
  'warning',
  'error',
  'info',
]

const hex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/

export const DEFAULT_THEME: Theme = {
  scheme: 'system',
  font: { ui: 'Public Sans', body: 'Public Sans', mono: 'Lilex' },
  size: { md: 16, lg: 16, lh: 1.7, block: 0.75, width: 46 },
  light: {
    background: '#f1f1f1', surface: '#fafafa', text: '#404040',
    textMuted: '#686868', textSubtle: '#686868', primary: '#88a0a8',
    action: '#88a0a8', outline: '#202020', outlineSubtle: '#e0dde6',
    success: '#b4ceb3', warning: '#f7ecca', error: '#b12941', info: '#686868',
  },
  dark: {
    background: '#1b1b1b', surface: '#181818', text: '#d1d1d1',
    textMuted: '#a8a8a8', textSubtle: '#a8a8a8', primary: '#88a0a8',
    action: '#88a0a8', outline: '#888888', outlineSubtle: '#454545',
    success: '#b4ceb3', warning: '#f7ecca', error: '#ea7189', info: '#a8a8a8',
  },
}

const colors = (raw: unknown, label: string): ThemeColors => {
  if (!raw || typeof raw !== 'object') throw new Error(`missing ${label}`)
  const o = raw as Record<string, unknown>
  const out = {} as ThemeColors
  for (const k of COLOR_KEYS) {
    const v = o[k]
    if (typeof v !== 'string' || !hex.test(v)) throw new Error(`invalid ${label}.${k}`)
    out[k] = v
  }
  return out
}

export function parseTheme(raw: string): Theme {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    throw new Error('invalid theme json')
  }
  if (!data || typeof data !== 'object') throw new Error('invalid theme')
  const o = data as Record<string, unknown>
  if (o.scheme !== 'system' && o.scheme !== 'light' && o.scheme !== 'dark') throw new Error('invalid scheme')
  const font = o.font as Record<string, unknown> | undefined
  if (!font || typeof font.ui !== 'string' || typeof font.body !== 'string' || typeof font.mono !== 'string')
    throw new Error('invalid font')
  const size = o.size as Record<string, unknown> | undefined
  if (!size || typeof size.md !== 'number' || typeof size.lg !== 'number') throw new Error('invalid size')
  const pos = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fallback)
  return {
    scheme: o.scheme,
    font: { ui: font.ui, body: font.body, mono: font.mono },
    size: {
      md: size.md,
      lg: size.lg,
      lh: pos(size.lh, 1.7),
      block: pos(size.block, 0.75),
      width: pos(size.width, 46),
    },
    light: colors(o.light, 'light'),
    dark: colors(o.dark, 'dark'),
  }
}
