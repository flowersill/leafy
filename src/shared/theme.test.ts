import { DEFAULT_THEME, parseTheme } from './theme'

it('parses the shipped default', () => {
  expect(parseTheme(JSON.stringify(DEFAULT_THEME)).font.ui).toBe('Public Sans')
  expect(parseTheme(JSON.stringify(DEFAULT_THEME)).font.body).toBe('Public Sans')
  expect(parseTheme(JSON.stringify(DEFAULT_THEME)).font.mono).toBe('Lilex')
  expect(parseTheme(JSON.stringify(DEFAULT_THEME)).light.text).toBe('#404040')
  expect(DEFAULT_THEME.light.textSubtle).toBe('#404040')
  expect(DEFAULT_THEME.dark.textSubtle).toBe('#888888')
  expect(parseTheme(JSON.stringify(DEFAULT_THEME)).size.lh).toBe(1.7)
  expect(parseTheme(JSON.stringify(DEFAULT_THEME)).size.block).toBe(0.75)
  expect(parseTheme(JSON.stringify(DEFAULT_THEME)).size.width).toBe(46)
})

it('defaults line-height, block gap, and width when size omits them', () => {
  const raw = JSON.parse(JSON.stringify(DEFAULT_THEME))
  delete raw.size.lh
  delete raw.size.block
  delete raw.size.width
  const t = parseTheme(JSON.stringify(raw))
  expect(t.size.lh).toBe(1.7)
  expect(t.size.block).toBe(0.75)
  expect(t.size.width).toBe(46)
})

it('rejects invalid json and missing keys', () => {
  expect(() => parseTheme('{')).toThrow()
  expect(() => parseTheme('{}')).toThrow()
  expect(() => parseTheme(JSON.stringify({ ...DEFAULT_THEME, scheme: 'neon' }))).toThrow()
})
