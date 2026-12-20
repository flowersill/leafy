import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { atomicWrite } from './atomicWrite'
import { listFolders } from './documentFiles'
import { stateDir } from './paths'

const file = () => join(stateDir(), 'folder-order.json')

async function loadFolderOrder(): Promise<string[]> {
  try {
    const names = JSON.parse(await readFile(file(), 'utf8'))
    return Array.isArray(names) ? names : []
  } catch {
    return []
  }
}

export async function orderedFolders(): Promise<string[]> {
  const [folders, order] = await Promise.all([listFolders(), loadFolderOrder()])
  // Keep only live folders, appending new ones in the default alphabetical order.
  const remaining = new Set(folders)
  return [...order.filter(name => remaining.delete(name)), ...remaining]
}

export async function saveFolderOrder(names: string[]): Promise<void> {
  await mkdir(stateDir(), { recursive: true })
  await atomicWrite(file(), JSON.stringify(names, null, 2))
}

export async function updateFolderOrder(from: string, to?: string): Promise<void> {
  const order = await loadFolderOrder()
  if (!order.includes(from)) return
  await saveFolderOrder(to ? order.map(name => name === from ? to : name) : order.filter(name => name !== from))
}
