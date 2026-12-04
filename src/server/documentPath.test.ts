import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isPathArg, normalizeDocumentName, resolveDocumentArg, ensureDocumentFile, prepareOpenArg } from './documentPath'

beforeEach(() => {
  process.env.LEAFY_FILES_DIR = mkdtempSync(join(tmpdir(), 'documents-'))
})

it('detects path args', () => {
  expect(isPathArg('foo')).toBe(false)
  expect(isPathArg('foo.md')).toBe(false)
  expect(isPathArg('./other.md')).toBe(true)
  expect(isPathArg('/abs/x.md')).toBe(true)
  expect(isPathArg('sub/x.md')).toBe(true)
})

it('normalizes names', () => {
  expect(normalizeDocumentName('foo.md')).toBe('foo')
  expect(normalizeDocumentName(' foo ')).toBe('foo')
  expect(() => normalizeDocumentName('')).toThrow('invalid document name')
  expect(() => normalizeDocumentName('.hidden')).toThrow('invalid document name')
  expect(() => normalizeDocumentName('../x')).toThrow('invalid document name')
  expect(() => normalizeDocumentName('a/b')).toThrow('invalid document name')
})

it('resolves names into LEAFY_FILES_DIR and paths from cwd', async () => {
  expect(await resolveDocumentArg('foo')).toBe(join(process.env.LEAFY_FILES_DIR!, 'foo.md'))
  expect(await resolveDocumentArg('foo.md')).toBe(join(process.env.LEAFY_FILES_DIR!, 'foo.md'))
  const cwd = mkdtempSync(join(tmpdir(), 'cwd-'))
  expect(await resolveDocumentArg('./other.md', cwd)).toBe(join(cwd, 'other.md'))
})

it('creates a missing document with a heading', async () => {
  const p = join(process.env.LEAFY_FILES_DIR!, 'idea.md')
  await ensureDocumentFile(p, 'idea')
  expect(existsSync(p)).toBe(true)
  expect(readFileSync(p, 'utf8')).toBe('# idea\n')
  await ensureDocumentFile(p, 'idea')
  expect(readFileSync(p, 'utf8')).toBe('# idea\n')
})

it('prepareOpenArg creates name-form files and leaves path-form missing', async () => {
  const created = await prepareOpenArg('widget')
  expect(created).toBe(join(process.env.LEAFY_FILES_DIR!, 'widget.md'))
  expect(readFileSync(created, 'utf8')).toBe('# widget\n')

  const cwd = mkdtempSync(join(tmpdir(), 'cwd-'))
  const missing = join(cwd, 'nope.md')
  await expect(prepareOpenArg('./nope.md', cwd)).resolves.toBe(missing)
  expect(existsSync(missing)).toBe(false)
})

it('resolves a unique folder document by bare name', async () => {
  const root = process.env.LEAFY_FILES_DIR!
  mkdirSync(join(root, 'review-folder'))
  writeFileSync(join(root, 'review-folder', 'folder-check.md'), '# folder-check\n')
  expect(await resolveDocumentArg('folder-check')).toBe(join(root, 'review-folder', 'folder-check.md'))
  expect(await resolveDocumentArg('folder-check.md')).toBe(join(root, 'review-folder', 'folder-check.md'))
})

it('prepareOpenArg opens a folder document without creating a root duplicate', async () => {
  const root = process.env.LEAFY_FILES_DIR!
  mkdirSync(join(root, 'review-folder'))
  const nested = join(root, 'review-folder', 'folder-check.md')
  writeFileSync(nested, '# folder-check\n')
  const opened = await prepareOpenArg('folder-check')
  expect(opened).toBe(nested)
  expect(existsSync(join(root, 'folder-check.md'))).toBe(false)
})

it('rejects duplicate bare-name stems with no filesystem writes', async () => {
  const root = process.env.LEAFY_FILES_DIR!
  writeFileSync(join(root, 'dup.md'), '# root\n')
  mkdirSync(join(root, 'box'))
  writeFileSync(join(root, 'box', 'dup.md'), '# nested\n')
  await expect(resolveDocumentArg('dup')).rejects.toThrow(/more than one document with that name/)
  await expect(prepareOpenArg('dup')).rejects.toThrow(/more than one document with that name/)
  expect(existsSync(join(root, 'dup.md'))).toBe(true)
  expect(existsSync(join(root, 'box', 'dup.md'))).toBe(true)
  // no extra write elsewhere
  expect(readFileSync(join(root, 'dup.md'), 'utf8')).toBe('# root\n')
  expect(readFileSync(join(root, 'box', 'dup.md'), 'utf8')).toBe('# nested\n')
})

it('ignores archive, trash, and hidden folders for bare-name lookup', async () => {
  const root = process.env.LEAFY_FILES_DIR!
  mkdirSync(join(root, 'archive'))
  writeFileSync(join(root, 'archive', 'only-arch.md'), '# arch\n')
  mkdirSync(join(root, 'trash'))
  writeFileSync(join(root, 'trash', 'only-trash.md'), '# trash\n')
  mkdirSync(join(root, '.hidden'))
  writeFileSync(join(root, '.hidden', 'only-hidden.md'), '# hidden\n')
  expect(await resolveDocumentArg('only-arch')).toBe(join(root, 'only-arch.md'))
  expect(await resolveDocumentArg('only-trash')).toBe(join(root, 'only-trash.md'))
  expect(await resolveDocumentArg('only-hidden')).toBe(join(root, 'only-hidden.md'))
})

it('missing bare name still resolves and creates only at the library root', async () => {
  const root = process.env.LEAFY_FILES_DIR!
  expect(await resolveDocumentArg('fresh')).toBe(join(root, 'fresh.md'))
  expect(existsSync(join(root, 'fresh.md'))).toBe(false)
  const created = await prepareOpenArg('fresh')
  expect(created).toBe(join(root, 'fresh.md'))
  expect(existsSync(created)).toBe(true)
  expect(existsSync(join(root, 'fresh.md'))).toBe(true)
})

it('keeps explicit absolute and relative path semantics unchanged', async () => {
  const root = process.env.LEAFY_FILES_DIR!
  mkdirSync(join(root, 'review'))
  writeFileSync(join(root, 'review', 'nested.md'), '# nested\n')
  const outside = mkdtempSync(join(tmpdir(), 'outside-'))
  const abs = join(outside, 'external.md')
  writeFileSync(abs, '# external\n')
  expect(await resolveDocumentArg(abs)).toBe(abs)
  expect(await resolveDocumentArg('./external.md', outside)).toBe(abs)
  // folder/name remains cwd-relative filesystem path, not a library selector
  const cwd = mkdtempSync(join(tmpdir(), 'cwd-'))
  mkdirSync(join(cwd, 'review'))
  writeFileSync(join(cwd, 'review', 'nested.md'), '# cwd nested\n')
  expect(await resolveDocumentArg('review/nested.md', cwd)).toBe(join(cwd, 'review', 'nested.md'))
  expect(await prepareOpenArg(abs)).toBe(abs)
  expect(existsSync(join(root, 'external.md'))).toBe(false)
})
