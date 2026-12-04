import { splitFrontmatter, joinFrontmatter } from './frontmatter'

const withFm = '---\ntitle: Hi\ntags: [a]\n---\n\n# Body\n'

it('splits frontmatter verbatim', () => {
  const { frontmatter, body } = splitFrontmatter(withFm)
  expect(frontmatter).toBe('title: Hi\ntags: [a]')
  expect(body).toBe('\n\n# Body\n')
})

it('round-trips exactly', () => {
  for (const t of [withFm, '# No fm\n', '---\na: 1\n---', '', '--\nnot fm\n']) {
    const { frontmatter, body } = splitFrontmatter(t)
    expect(joinFrontmatter(frontmatter, body)).toBe(t)
  }
})

it('no frontmatter yields null', () => {
  expect(splitFrontmatter('# Hey\n').frontmatter).toBeNull()
})

it('inserts a newline when adding frontmatter to a heading', () => {
  const full = joinFrontmatter('tags: [projects]', '# Title\n')
  expect(full).toBe('---\ntags: [projects]\n---\n# Title\n')
  expect(splitFrontmatter(full).frontmatter).toBe('tags: [projects]')
  expect(splitFrontmatter(full).body).toBe('\n# Title\n')
})
