import { mkdir, writeFile, access, readdir, stat } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { documentDir } from './paths'

const RESERVED_FOLDERS = new Set(['archive', 'trash'])

export function isPathArg(arg: string): boolean {
  return arg.startsWith('.') || arg.includes('/')
}

export function normalizeDocumentName(name: string): string {
  let n = name.trim()
  if (n.toLowerCase().endsWith('.md')) n = n.slice(0, -3)
  if (!n || n.startsWith('.') || n.includes('/') || n.includes('..')) throw new Error('invalid document name')
  return n
}

async function liveBareNameHits(stem: string, dir: string): Promise<string[]> {
  const file = `${stem}.md`
  const hits: string[] = []
  try {
    const root = join(dir, file)
    if ((await stat(root)).isFile()) hits.push(root)
  } catch {
    // not at library root
  }
  let names: string[]
  try {
    names = await readdir(dir)
  } catch {
    return hits
  }
  for (const name of names) {
    if (name.startsWith('.') || RESERVED_FOLDERS.has(name)) continue
    const folderPath = join(dir, name)
    try {
      if (!(await stat(folderPath)).isDirectory()) continue
      const nested = join(folderPath, file)
      if ((await stat(nested)).isFile()) hits.push(nested)
    } catch {
      // not a visible folder hit
    }
  }
  return hits
}

/** Resolve a CLI document argument. Bare names search live root + one-level folders. */
export async function resolveDocumentArg(arg: string, cwd = process.cwd()): Promise<string> {
  if (isPathArg(arg)) return resolve(cwd, arg)
  const stem = normalizeDocumentName(arg)
  const rootPath = join(documentDir(), `${stem}.md`)
  const hits = await liveBareNameHits(stem, documentDir())
  if (hits.length > 1) throw new Error('more than one document with that name')
  if (hits.length === 1) return hits[0]
  return rootPath
}

export async function ensureDocumentFile(absPath: string, heading: string): Promise<void> {
  try {
    await access(absPath)
  } catch {
    await mkdir(dirname(absPath), { recursive: true })
    await writeFile(absPath, `# ${heading}\n`, 'utf8')
  }
}

export async function prepareOpenArg(arg: string, cwd = process.cwd()): Promise<string> {
  const abs = await resolveDocumentArg(arg, cwd)
  if (!isPathArg(arg)) {
    await mkdir(documentDir(), { recursive: true })
    await ensureDocumentFile(abs, normalizeDocumentName(arg))
  }
  return abs
}
