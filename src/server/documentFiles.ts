import { link, lstat, mkdir, readdir, readFile, rename, rmdir, stat, unlink } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { documentDir } from './paths'
import { normalizeDocumentName } from './documentPath'
import { parseTags, setTags, tagsFromMarkdown } from '../shared/tags'
import { joinFrontmatter, splitFrontmatter } from '../shared/frontmatter'
import { atomicWrite } from './atomicWrite'

export class DocumentFileError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export type FolderDocument = { name: string; path: string; title: string; tags: string[]; mtime: number }

const titleOf = (text: string, filePath: string) =>
  text.match(/^#\s+(.+)$/m)?.[1].trim() ?? basename(filePath, '.md')

export const archiveDir = (dir = documentDir()) => join(dir, 'archive')
export const trashDir = (dir = documentDir()) => join(dir, 'trash')

const RESERVED_FOLDERS = new Set(['archive', 'trash'])

export function normalizeFolderName(name: string): string {
  const n = name.trim().replace(/\/+$/, '')
  if (!n || n.startsWith('.') || n.includes('/') || n.includes('\\') || n.includes('..') || RESERVED_FOLDERS.has(n.toLowerCase()))
    throw new DocumentFileError(400, 'invalid folder name')
  return n
}

export async function listFolders(dir = documentDir()): Promise<string[]> {
  let names: string[]
  try {
    names = await readdir(dir)
  } catch {
    return []
  }
  const out: string[] = []
  for (const name of names) {
    if (name.startsWith('.') || RESERVED_FOLDERS.has(name.toLowerCase())) continue
    const path = join(dir, name)
    const s = await stat(path)
    if (s.isDirectory()) out.push(name)
  }
  out.sort((a, b) => a.localeCompare(b))
  return out
}

export async function createFolder(name: string, dir = documentDir()): Promise<string> {
  const n = normalizeFolderName(name)
  const path = join(dir, n)
  try {
    await mkdir(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new DocumentFileError(409, 'already exists')
    throw error
  }
  return n
}

async function folderPath(name: string, dir: string): Promise<string> {
  const path = join(dir, normalizeFolderName(name))
  if (!(await entryAt(path))?.isDirectory()) throw new DocumentFileError(404, 'folder not found')
  return path
}

async function entryAt(path: string) {
  try {
    return await lstat(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}

export async function renameFolder(name: string, nextName: string, dir = documentDir()): Promise<string> {
  const next = normalizeFolderName(nextName)
  const from = await folderPath(name, dir)
  const to = join(dir, next)
  if (from === to) return next
  if (await entryAt(to)) throw new DocumentFileError(409, 'a file or folder with that name already exists')
  await rename(from, to)
  return next
}

export async function deleteFolder(name: string, expectedCount?: number, dir = documentDir()): Promise<void> {
  const folder = await folderPath(name, dir)
  const entries = await readdir(folder, { withFileTypes: true })
  if (entries.some(entry => !entry.isFile() || entry.name.startsWith('.') || !entry.name.endsWith('.md'))) {
    throw new DocumentFileError(409, 'the folder contains items other than library documents')
  }
  if (expectedCount !== undefined && expectedCount !== entries.length) {
    throw new DocumentFileError(409, 'the folder contents changed. Review the new document count and try again.')
  }
  const moves = entries.map(({ name }) => ({ from: join(folder, name), to: join(dir, name), name }))
  for (const { to, name } of moves) {
    if (await entryAt(to)) throw new DocumentFileError(409, `the home list already contains ${name}`)
  }

  // Reserve every destination before removing any source. A hard link refuses
  // to replace an entry that appeared after the collision preflight.
  const linked: typeof moves = []
  const removed = new Set<string>()
  try {
    for (const move of moves) {
      try {
        await link(move.from, move.to)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
          throw new DocumentFileError(409, `the home list already contains ${move.name}`)
        }
        throw error
      }
      linked.push(move)
    }
    for (const { from } of linked) {
      await unlink(from)
      removed.add(from)
    }
    await rmdir(folder)
  } catch (error) {
    for (const { from, to } of linked) {
      if (removed.has(from)) await link(to, from)
      await unlink(to)
    }
    throw error
  }
}

export async function findLiveDocument(name: string, dir = documentDir()): Promise<string> {
  const n = normalizeDocumentName(name)
  const file = `${n}.md`
  const hits: string[] = []
  try {
    const root = join(dir, file)
    const s = await stat(root)
    if (s.isFile()) hits.push(root)
  } catch {
    // not at the library root
  }
  for (const folder of await listFolders(dir)) {
    const path = join(dir, folder, file)
    try {
      const s = await stat(path)
      if (s.isFile()) hits.push(path)
    } catch {
      // not in this folder
    }
  }
  if (hits.length === 0) throw new DocumentFileError(404, 'not found')
  if (hits.length > 1) throw new DocumentFileError(409, 'more than one document with that name')
  return hits[0]
}

function documentFileIn(name: string, folder: string, dir: string): string {
  const n = normalizeDocumentName(name)
  const src = !folder || folder === '/' ? '' : normalizeFolderName(folder)
  return src ? join(dir, src, `${n}.md`) : join(dir, `${n}.md`)
}

export async function resolveLiveDocument(name: string, fromFolder: string | undefined, dir = documentDir()): Promise<string> {
  if (fromFolder === undefined) return findLiveDocument(name, dir)
  const path = documentFileIn(name, fromFolder, dir)
  try {
    const s = await stat(path)
    if (!s.isFile()) throw new DocumentFileError(404, 'not found')
  } catch (e) {
    if (e instanceof DocumentFileError) throw e
    throw new DocumentFileError(404, 'not found')
  }
  return path
}

export async function moveLiveDocument(
  name: string,
  folder: string,
  dir = documentDir(),
  fromFolder?: string,
): Promise<string> {
  const from = await resolveLiveDocument(name, fromFolder, dir)
  const n = basename(from, '.md')
  const destFolder = !folder || folder === '/' ? '' : normalizeFolderName(folder)
  if (destFolder && !(await listFolders(dir)).includes(destFolder)) throw new DocumentFileError(404, 'no such folder')
  const dest = destFolder ? join(dir, destFolder, `${n}.md`) : join(dir, `${n}.md`)
  if (resolve(from) === resolve(dest)) return dest
  await moveDocument(from, dest)
  return dest
}

export async function listDocumentFolder(dir: string): Promise<FolderDocument[]> {
  let names: string[]
  try {
    names = await readdir(dir)
  } catch {
    return []
  }
  const out: FolderDocument[] = []
  for (const name of names) {
    if (name.startsWith('.') || !name.endsWith('.md')) continue
    const path = join(dir, name)
    const s = await stat(path)
    if (!s.isFile()) continue
    const text = await readFile(path, 'utf8')
    out.push({ name, path, title: titleOf(text, path), tags: tagsFromMarkdown(text), mtime: s.mtimeMs })
  }
  out.sort((a, b) => b.mtime - a.mtime)
  return out
}

export async function moveDocument(fromAbs: string, toAbs: string): Promise<void> {
  let fromStat
  try {
    fromStat = await stat(fromAbs)
  } catch {
    throw new DocumentFileError(404, 'not found')
  }
  if (!fromStat.isFile()) throw new DocumentFileError(404, 'not found')
  try {
    const destStat = await stat(toAbs)
    const sameFile = destStat.dev === fromStat.dev && destStat.ino === fromStat.ino
    if (!sameFile && (destStat.isFile() || destStat.isDirectory())) throw new DocumentFileError(409, 'already exists')
  } catch (e) {
    if (e instanceof DocumentFileError) throw e
  }
  await mkdir(dirname(toAbs), { recursive: true })
  await rename(fromAbs, toAbs)
}

export function livePath(name: string, dir = documentDir()) {
  return join(dir, `${normalizeDocumentName(name)}.md`)
}

export async function resolveLiveDocumentPath(name: string, filePath: string, dir = documentDir()): Promise<string> {
  const parts = relative(resolve(dir), resolve(filePath)).split(sep)
  if (parts.length > 2 || parts.some(part => !part || part === '.' || part === '..') ||
      parts[parts.length - 1] !== `${normalizeDocumentName(name)}.md`) {
    throw new DocumentFileError(400, 'invalid path')
  }
  return resolveLiveDocument(name, parts.length === 2 ? parts[0] : '', dir)
}

export async function freeDocumentPath(dir: string, stem: string): Promise<string> {
  for (let i = 1; ; i++) {
    const path = join(dir, i === 1 ? `${stem}.md` : `${stem} (${i}).md`)
    try {
      await stat(path)
    } catch {
      return path
    }
  }
}

export async function addTagToLiveDocument(name: string, tag: string): Promise<string[]> {
  const t = tag.trim()
  if (!t) throw new DocumentFileError(400, 'tag required')
  const path = await findLiveDocument(name)
  const text = await readFile(path, 'utf8')
  const { frontmatter, body } = splitFrontmatter(text)
  const nextFm = setTags(frontmatter, [...parseTags(frontmatter), t])
  const fm = nextFm.trim() ? nextFm : null
  await atomicWrite(path, joinFrontmatter(fm, body))
  return parseTags(fm)
}

export async function emptyTrash(dir = documentDir()): Promise<number> {
  const trash = trashDir(dir)
  let names: string[]
  try {
    names = await readdir(trash)
  } catch {
    return 0
  }
  let n = 0
  for (const name of names) {
    if (name.startsWith('.') || !name.endsWith('.md')) continue
    const path = join(trash, name)
    const s = await stat(path)
    if (!s.isFile()) continue
    await unlink(path)
    n++
  }
  return n
}
