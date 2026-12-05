import { DEFAULT_THEME } from '../shared/theme'
import { applyTheme } from './applyTheme'

it('sets font-body from the theme', () => {
  applyTheme({ ...DEFAULT_THEME, scheme: 'light', font: { ...DEFAULT_THEME.font, body: 'Georgia' } })
  expect(document.documentElement.style.getPropertyValue('--font-body')).toContain('Georgia')
  expect(document.documentElement.dataset.theme).toBe('light')
})

it('uses a monospace stack for Arial mono and the named face otherwise', () => {
  applyTheme({ ...DEFAULT_THEME, scheme: 'light', font: { ...DEFAULT_THEME.font, mono: 'Arial' } })
  expect(document.documentElement.style.getPropertyValue('--font-mono')).toContain('ui-monospace')
  applyTheme({ ...DEFAULT_THEME, scheme: 'light', font: { ...DEFAULT_THEME.font, mono: 'JetBrains Mono' } })
  expect(document.documentElement.style.getPropertyValue('--font-mono')).toContain('JetBrains Mono')
})

it('sets line-height, block gap, and editor width from the theme', () => {
  applyTheme({
    ...DEFAULT_THEME,
    scheme: 'light',
    size: { ...DEFAULT_THEME.size, lh: 1.7, block: 1, width: 52 },
  })
  expect(document.documentElement.style.getPropertyValue('--line')).toBe('1.7')
  expect(document.documentElement.style.getPropertyValue('--block')).toBe('1em')
  expect(document.documentElement.style.getPropertyValue('--measure')).toBe('52rem')
})

it('maps the theme color roles independently without a background special case', () => {
  const light = {
    ...DEFAULT_THEME.light,
    textMuted: '#111111',
    textSubtle: '#222222',
    primary: '#333333',
    action: '#444444',
    success: '#555555',
    info: '#666666',
  }
  applyTheme({ ...DEFAULT_THEME, scheme: 'light', light })
  const style = document.documentElement.style
  expect(style.getPropertyValue('--muted')).toBe('#111111')
  expect(style.getPropertyValue('--text-subtle')).toBe('#222222')
  expect(style.getPropertyValue('--primary')).toBe('#333333')
  expect(style.getPropertyValue('--accent')).toBe('#444444')
  expect(style.getPropertyValue('--ring')).toBe('#444444')
  expect(style.getPropertyValue('--accent-fg')).toBe('#fafafa')
  expect(style.getPropertyValue('--success')).toBe('#555555')
  expect(style.getPropertyValue('--info')).toBe('#666666')
})
