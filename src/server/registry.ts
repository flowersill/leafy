import { readFile, writeFile, stat } from 'node:fs/promises'
import { mkdirSync } from 'node:fs'
import { join, basename, resolve } from 'node:path'
import { docIdForPath, sha256Hex } from '../shared/hash'
import type { DocInfo } from '../shared/protocol'
import { stateDir } from './paths'

export interface Doc {
  id: string
  path: string
  canonicalText: string
  canonicalHash: string
  lastWriteHash: string | null
}

const titleOf = (text: string, path: string) => text.match(/^#\s+(.+)$/m)?.[1].trim() ?? basename(path)

export class DocRegistry {
  private docs = new Map<string, Doc>()

  get(id: string) {
    return this.docs.get(id)
  }

  byPath(absPath: string) {
    const resolved = resolve(absPath)
    return this.all().find(d => d.path === resolved)
  }

  all() {
    return [...this.docs.values()]
  }

  async openDoc(absPath: string): Promise<Doc> {
    absPath = resolve(absPath)
    const existing = this.byPath(absPath) ?? this.docs.get(docIdForPath(absPath))
    if (existing) return existing
    const s = await stat(absPath)
    if (s.size > 2 * 1024 * 1024) throw new Error('File is larger than 2 MB; leafy only opens small text files.')
    const text = await readFile(absPath, 'utf8')
    if (text.includes('\0')) throw new Error('File does not look like text; leafy only opens UTF-8 markdown.')
    const id = docIdForPath(absPath)
    const doc: Doc = { id, path: absPath, canonicalText: text, canonicalHash: sha256Hex(text), lastWriteHash: null }
    this.docs.set(id, doc)
    await this.recordRecents([{ id, path: absPath, title: titleOf(text, absPath) }])
    return doc
  }

  async movePath(id: string, absPath: string): Promise<Doc> {
    const doc = this.docs.get(id)
    if (!doc) throw new Error('unknown doc')
    await this.movePaths([{ doc, path: absPath }])
    return doc
  }

  async movePaths(moves: { doc: Doc; path: string }[]) {
    if (!moves.length) return
    const infos = moves.map(({ doc, path }) => {
      doc.path = resolve(path)
      return { id: doc.id, path: doc.path, title: titleOf(doc.canonicalText, doc.path) }
    })
    await this.recordRecents(infos)
  }

  private recentPath() {
    return join(stateDir(), 'recent.json')
  }

  async recent(): Promise<DocInfo[]> {
    try {
      return JSON.parse(await readFile(this.recentPath(), 'utf8'))
    } catch {
      return []
    }
  }

  private async recordRecents(infos: DocInfo[]) {
    const previous = (await this.recent()).filter(doc =>
      !infos.some(info => doc.id === info.id || doc.path === info.path),
    )
    const list = [...infos, ...previous].slice(0, 30)
    mkdirSync(stateDir(), { recursive: true })
    await writeFile(this.recentPath(), JSON.stringify(list, null, 2), 'utf8')
  }
}
