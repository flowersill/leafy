import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { addTagToLiveDocument, archiveDir, createFolder, emptyTrash, listFolders, listDocumentFolder, livePath, moveLiveDocument, moveDocument, DocumentFileError, trashDir } from './documentFiles'
import { documentDir } from './paths'

beforeEach(() => {
  process.env.LEAFY_FILES_DIR = mkdtempSync(join(tmpdir(), 'files-'))
})

it('archives, unarchives, deletes, restores, and empties trash', async () => {
  const dir = documentDir()
  const live = livePath('a')
  mkdirSync(dir, { recursive: true })
  writeFileSync(live, '# A\n')
  await moveDocument(live, join(archiveDir(), 'a.md'))
  expect(existsSync(live)).toBe(false)
  expect(readFileSync(join(archiveDir(), 'a.md'), 'utf8')).toBe('# A\n')
  expect(await listDocumentFolder(dir)).toHaveLength(0)
  expect((await listDocumentFolder(archiveDir())).map(s => s.name)).toEqual(['a.md'])
  expect((await listDocumentFolder(archiveDir()))[0].tags).toEqual([])

  await moveDocument(join(archiveDir(), 'a.md'), live)
  expect(existsSync(live)).toBe(true)

  await moveDocument(live, join(trashDir(), 'a.md'))
  expect((await listDocumentFolder(trashDir())).map(s => s.name)).toEqual(['a.md'])
  await moveDocument(join(trashDir(), 'a.md'), live)

  writeFileSync(join(archiveDir(), 'a.md'), '# clash\n')
  await expect(moveDocument(live, join(archiveDir(), 'a.md'))).rejects.toMatchObject({ status: 409 })

  await expect(moveDocument(join(dir, 'missing.md'), join(trashDir(), 'missing.md'))).rejects.toBeInstanceOf(DocumentFileError)

  await moveDocument(live, join(trashDir(), 'a.md'))
  expect(await emptyTrash()).toBe(1)
  expect(await listDocumentFolder(trashDir())).toHaveLength(0)
})

it('reads tags from folder files', async () => {
  const dir = documentDir()
  mkdirSync(archiveDir(), { recursive: true })
  writeFileSync(join(archiveDir(), 'tagged.md'), '---\ntags: [old]\n---\n\n# Old\n')
  const list = await listDocumentFolder(archiveDir())
  expect(list[0].tags).toEqual(['old'])
})

it('creates a real folder and moves a document without writing the folder into the file', async () => {
  const dir = documentDir()
  mkdirSync(dir, { recursive: true })
  writeFileSync(livePath('note'), '# Note\n\nstays markdown\n')
  expect(await createFolder('box')).toBe('box')
  expect(await listFolders()).toEqual(['box'])
  await createFolder('empty')
  expect(await listFolders()).toEqual(['box', 'empty'])
  const dest = await moveLiveDocument('note', 'box')
  expect(dest).toBe(join(dir, 'box', 'note.md'))
  expect(existsSync(livePath('note'))).toBe(false)
  expect(readFileSync(dest, 'utf8')).toBe('# Note\n\nstays markdown\n')
  const back = await moveLiveDocument('note', '/')
  expect(back).toBe(livePath('note'))
  expect(readFileSync(back, 'utf8')).toBe('# Note\n\nstays markdown\n')
  await expect(createFolder('archive')).rejects.toMatchObject({ status: 400 })
  await expect(createFolder('box')).rejects.toMatchObject({ status: 409 })
})

it('keeps the same filename in two folders and refuses a drop onto the copy', async () => {
  const dir = documentDir()
  mkdirSync(join(dir, 'test'), { recursive: true })
  mkdirSync(join(dir, 'box'))
  writeFileSync(join(dir, 'test.md'), '# root\n')
  writeFileSync(join(dir, 'test', 'test.md'), '# nested\n')
  await expect(moveLiveDocument('test', 'test', dir, '')).rejects.toMatchObject({ status: 409, message: 'already exists' })
  expect(readFileSync(join(dir, 'test.md'), 'utf8')).toBe('# root\n')
  expect(readFileSync(join(dir, 'test', 'test.md'), 'utf8')).toBe('# nested\n')
  const dest = await moveLiveDocument('test', 'box', dir, '')
  expect(dest).toBe(join(dir, 'box', 'test.md'))
  expect(readFileSync(dest, 'utf8')).toBe('# root\n')
  expect(readFileSync(join(dir, 'test', 'test.md'), 'utf8')).toBe('# nested\n')
})

it('moves a nested document back to root beside a same-named folder and another copy', async () => {
  const dir = documentDir()
  mkdirSync(join(dir, 'test'), { recursive: true })
  mkdirSync(join(dir, 'box'))
  writeFileSync(join(dir, 'test', 'test.md'), '# nested\n')
  writeFileSync(join(dir, 'box', 'test.md'), '# other\n')
  const dest = await moveLiveDocument('test', '', dir, 'test')
  expect(dest).toBe(join(dir, 'test.md'))
  expect(readFileSync(dest, 'utf8')).toBe('# nested\n')
  expect(readFileSync(join(dir, 'box', 'test.md'), 'utf8')).toBe('# other\n')
  expect(existsSync(join(dir, 'test'))).toBe(true)
})

it('adds a tag to a live document file', async () => {
  mkdirSync(documentDir(), { recursive: true })
  writeFileSync(livePath('note'), '# Note\n')
  expect(await addTagToLiveDocument('note', 'draft')).toEqual(['draft'])
  expect(readFileSync(livePath('note'), 'utf8')).toMatch(/^---\ntags: \[draft\]\n---\n/)
  expect(await addTagToLiveDocument('note', 'client')).toEqual(['draft', 'client'])
})
