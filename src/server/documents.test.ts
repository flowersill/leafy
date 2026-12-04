import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createDocumentFile, listDocuments } from './documents'

beforeEach(() => {
  process.env.LEAFY_STATE_DIR = mkdtempSync(join(tmpdir(), 'document-state-'))
})

it('lists root and one folder level, and skips reserved dirs and deeper files', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lib-'))
  writeFileSync(join(dir, 'alpha.md'), '# Alpha title\n')
  writeFileSync(join(dir, '.hidden.md'), '# Hidden\n')
  writeFileSync(join(dir, 'note.txt'), 'nope')
  mkdirSync(join(dir, 'nested'))
  writeFileSync(join(dir, 'nested', 'inside.md'), '# Inside\n')
  mkdirSync(join(dir, 'nested', 'deeper'), { recursive: true })
  writeFileSync(join(dir, 'nested', 'deeper', 'nope.md'), '# Too deep\n')
  mkdirSync(join(dir, 'archive'))
  writeFileSync(join(dir, 'archive', 'old.md'), '# Old\n')
  mkdirSync(join(dir, 'empty-box'))
  const list = await listDocuments(dir, () => false)
  expect(list.map(s => s.name).sort()).toEqual(['alpha.md', 'inside.md'])
  expect(list.find(s => s.name === 'alpha.md')).toMatchObject({
    title: 'Alpha title',
    tags: [],
    active: false,
    folder: '',
    path: join(dir, 'alpha.md'),
  })
  expect(list.find(s => s.name === 'inside.md')?.folder).toBe('nested')
})

it('filename without heading is the title', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lib-'))
  writeFileSync(join(dir, 'bare.md'), 'no heading here\n')
  const list = await listDocuments(dir, () => false)
  expect(list[0].title).toBe('bare')
})

it('creates a document in one folder and rejects a second level', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lib-'))
  const path = await createDocumentFile(dir, 'test/new-file.md')
  expect(path).toBe(join(dir, 'test', 'new-file.md'))
  expect(existsSync(join(dir, 'test'))).toBe(true)
  expect(readFileSync(path, 'utf8')).toBe('# new-file\n')
  const listed = await listDocuments(dir, () => false)
  expect(listed.find(s => s.name === 'new-file.md')?.folder).toBe('test')
  await expect(createDocumentFile(dir, 'a/b/c.md')).rejects.toThrow('invalid document name')
  await expect(createDocumentFile(dir, '../x')).rejects.toThrow('invalid document name')
  expect(await createDocumentFile(dir, 'plain.md')).toBe(join(dir, 'plain.md'))
})

it('rejects only a file already at that path', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lib-'))
  mkdirSync(join(dir, 'test'))
  writeFileSync(join(dir, 'test', 'asdf.md'), '# nested\n')
  writeFileSync(join(dir, 'other.md'), '# other\n')
  const created = await createDocumentFile(dir, 'asdf')
  expect(created).toBe(join(dir, 'asdf.md'))
  expect(readFileSync(created, 'utf8')).toBe('# asdf\n')
  await expect(createDocumentFile(dir, 'asdf')).rejects.toMatchObject({ status: 409, message: 'already exists' })
  const besideFolder = await createDocumentFile(dir, 'test')
  expect(besideFolder).toBe(join(dir, 'test.md'))
  expect(existsSync(join(dir, 'test'))).toBe(true)
})

it('reads tags from frontmatter', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lib-'))
  writeFileSync(join(dir, 'tagged.md'), '---\ntags: [draft, client]\n---\n\n# Tagged\n')
  const list = await listDocuments(dir, () => false)
  expect(list[0].tags).toEqual(['draft', 'client'])
})
