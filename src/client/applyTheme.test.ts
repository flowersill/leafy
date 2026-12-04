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
