import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { stateDir } from './paths'
import { normalizeDocumentName } from './documentPath'
import { applyOrder } from './documentOrder'

const file = () => join(stateDir(), 'order.json')

export async function loadOrder(): Promise<string[]> {
  try {
    const raw = JSON.parse(await readFile(file(), 'utf8'))
    return Array.isArray(raw) ? raw.map(String) : []
  } catch {
    return []
  }
}

export async function saveOrder(names: string[]): Promise<string[]> {
  const cleaned: string[] = []
  for (const n of names) {
    try {
      cleaned.push(normalizeDocumentName(String(n)))
    } catch {
      // skip invalid
    }
  }
  await mkdir(stateDir(), { recursive: true })
  await writeFile(file(), JSON.stringify(cleaned, null, 2), 'utf8')
  return cleaned
}

export async function orderedDocuments<T extends { name: string; mtime: number }>(rows: T[]): Promise<T[]> {
  return applyOrder(rows, await loadOrder())
}
