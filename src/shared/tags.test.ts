import { countTags, parseTags, setTags, tagsFromMarkdown } from './tags'
import { joinFrontmatter } from './frontmatter'

it('parses a flow list', () => {
  expect(parseTags('title: Hi\ntags: [draft, client]')).toEqual(['draft', 'client'])
})

it('parses quoted names and a block list', () => {
  expect(parseTags('tags: ["foo bar", baz]')).toEqual(['foo bar', 'baz'])
  expect(parseTags('tags:\n  - one\n  - two\n')).toEqual(['one', 'two'])
})

it('returns nothing when tags are missing', () => {
  expect(parseTags(null)).toEqual([])
  expect(parseTags('title: Hi')).toEqual([])
})

it('writes tags without dropping other keys', () => {
  expect(setTags('title: Hi', ['a', 'b'])).toBe('title: Hi\ntags: [a, b]')
  expect(setTags('title: Hi\ntags: [old]\n', ['new'])).toBe('title: Hi\ntags: [new]\n')
})

it('creates a tags line from empty frontmatter and can clear it', () => {
  expect(setTags(null, ['x'])).toBe('tags: [x]')
  expect(setTags('tags: [x]\ntitle: Hi', [])).toBe('title: Hi')
  expect(setTags('tags: [x]', [])).toBe('')
})

it('reads tags from markdown via splitFrontmatter', () => {
  expect(tagsFromMarkdown('---\ntags: [projects]\n---\n\n# Title\n')).toEqual(['projects'])
  expect(tagsFromMarkdown('# No fm\n')).toEqual([])
  const glued = joinFrontmatter('tags: [a]', '# Heading\n')
  expect(tagsFromMarkdown(glued)).toEqual(['a'])
})

it('counts unique tags for filter chips', () => {
  const items = [
    { title: 'a', tags: ['draft', 'client'] },
    { title: 'b', tags: ['draft'] },
    { title: 'c' },
  ]
  expect(countTags(items)).toEqual([
    { name: 'draft', count: 2 },
    { name: 'client', count: 1 },
  ])
})
