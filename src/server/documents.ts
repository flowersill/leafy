import { readdir, stat, readFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { ensureDocumentFile, normalizeDocumentName } from './documentPath'
import { listFolders, normalizeFolderName, DocumentFileError } from './documentFiles'
import { orderedDocuments } from './documentOrderStore'
import { tagsFromMarkdown } from '../shared/tags'

export type DocumentInfo = {
  name: string
  path: string
  title: string
  tags: string[]
  mtime: number
  folder: string
  active: boolean
}

const titleOf = (text: string, filePath: string) =>
  text.match(/^#\s+(.+)$/m)?.[1].trim() ?? basename(filePath, '.md')

const readDocument = async (
  dir: string,
  name: string,
  folder: string,
  isActive: (absPath: string) => boolean,
): Promise<DocumentInfo | null> => {
  if (name.startsWith('.') || !name.endsWith('.md')) return null
  const path = join(dir, name)
  const s = await stat(path)
  if (!s.isFile()) return null
  const text = await readFile(path, 'utf8')
  return {
    name,
    path,
    title: titleOf(text, path),
    tags: tagsFromMarkdown(text),
    mtime: s.mtimeMs,
    folder,
    active: isActive(path),
  }
}

export async function listDocuments(dir: string, isActive: (absPath: string) => boolean): Promise<DocumentInfo[]> {
  let names: string[]
  try {
    names = await readdir(dir)
  } catch {
    return []
  }
  const out: DocumentInfo[] = []
  for (const name of names) {
    const row = await readDocument(dir, name, '', isActive).catch(() => null)
    if (row) out.push(row)
  }
  for (const folder of await listFolders(dir)) {
    let inner: string[]
    try {
      inner = await readdir(join(dir, folder))
    } catch {
      continue
    }
    for (const name of inner) {
      const row = await readDocument(join(dir, folder), name, folder, isActive).catch(() => null)
      if (row) out.push(row)
    }
  }
  out.sort((a, b) => b.mtime - a.mtime)
  return orderedDocuments(out)
}

export function parseNewDocumentName(name: string): { folder: string; stem: string } {
  let n = name.trim().replace(/\\/g, '/')
  if (n.toLowerCase().endsWith('.md')) n = n.slice(0, -3)
  if (!n || n.startsWith('/') || n.endsWith('/')) throw new Error('invalid document name')
  const parts = n.split('/')
  if (parts.length > 2) throw new Error('invalid document name')
  if (parts.length === 1) return { folder: '', stem: normalizeDocumentName(parts[0]) }
  let folder: string
  try {
    folder = normalizeFolderName(parts[0])
  } catch {
    throw new Error('invalid document name')
  }
  return { folder, stem: normalizeDocumentName(parts[1]) }
}

export async function createDocumentFile(dir: string, name: string): Promise<string> {
  const { folder, stem } = parseNewDocumentName(name)
  const path = folder ? join(dir, folder, `${stem}.md`) : join(dir, `${stem}.md`)
  try {
    const existing = await stat(path)
    if (existing.isFile()) throw new DocumentFileError(409, 'already exists')
  } catch (e) {
    if (e instanceof DocumentFileError) throw e
  }
  await ensureDocumentFile(path, stem)
  return path
}
