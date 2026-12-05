import type { Theme, ThemeColors } from '../shared/theme'

let currentTheme: Theme | null = null
let schemeMq: MediaQueryList | null = null

const stack = (name: string) =>
  name === 'Arial' ? '"Arial", Helvetica, sans-serif' : `"${name}", sans-serif`

const stackMono = (name: string) =>
  name === 'Arial'
    ? 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
    : `"${name}", ui-monospace, monospace`

const cssColor = (c: ThemeColors) => {
  const el = document.documentElement
  el.style.setProperty('--bg', c.background)
  el.style.setProperty('--fg', c.text)
  el.style.setProperty('--surface-fg', c.text)
  el.style.setProperty('--muted', c.textMuted)
  el.style.setProperty('--text-subtle', c.textSubtle)
  el.style.setProperty('--border', c.outlineSubtle)
  el.style.setProperty('--input', c.outline)
  el.style.setProperty('--accent', c.action)
  el.style.setProperty('--primary', c.primary)
  el.style.setProperty('--accent-fg', '#fafafa')
  el.style.setProperty('--subtle', c.outlineSubtle)
  el.style.setProperty('--subtle-fg', c.text)
  el.style.setProperty('--danger', '#ea7189')
  el.style.setProperty('--danger-text', c.error)
  el.style.setProperty('--ring', c.action)
  el.style.setProperty('--surface', c.surface)
  el.style.setProperty('--success', c.success)
  el.style.setProperty('--warning', c.warning)
  el.style.setProperty('--info', c.info)
}

export function resolvedScheme(theme: Theme): 'light' | 'dark' {
  if (theme.scheme === 'light' || theme.scheme === 'dark') return theme.scheme
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function applyTheme(theme: Theme) {
  currentTheme = theme
  const el = document.documentElement
  el.style.setProperty('--font-ui', stack(theme.font.ui))
  el.style.setProperty('--font-body', stack(theme.font.body))
  el.style.setProperty('--font-mono', stackMono(theme.font.mono))
  el.style.setProperty('--size-md', `${theme.size.md}px`)
  el.style.setProperty('--size-lg', `${theme.size.lg}px`)
  el.style.setProperty('--line', String(theme.size.lh))
  el.style.setProperty('--block', `${theme.size.block}em`)
  el.style.setProperty('--measure', `${theme.size.width}rem`)
  const mode = resolvedScheme(theme)
  cssColor(mode === 'dark' ? theme.dark : theme.light)
  el.dataset.theme = mode
  if (!schemeMq) {
    schemeMq = window.matchMedia('(prefers-color-scheme: dark)')
    schemeMq.addEventListener('change', () => {
      if (currentTheme?.scheme === 'system') applyTheme(currentTheme)
    })
  }
}
