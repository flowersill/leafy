import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { stateDir } from './paths'

export type IdentityType = 'user' | 'agent'
export type Identity = { type: IdentityType; name: string }

const file = () => join(stateDir(), 'identities.json')

export function upsertIdentity(list: Identity[], ident: Identity): Identity[] {
  const name = ident.name.trim()
  if (!name) return list
  if (ident.type === 'user') return [{ type: 'user', name }, ...list.filter(i => i.type !== 'user')]
  return [...list.filter(i => !(i.type === 'agent' && i.name === name)), { type: 'agent', name }]
}

export function currentName(list: Identity[], type: IdentityType, fallback: string): string {
  const matches = list.filter(i => i.type === type)
  if (!matches.length) return fallback
  return type === 'user' ? matches[0].name : matches[matches.length - 1].name
}

export function formatIdentities(list: Identity[]): string {
  return list.map(i => `${i.type}\t${i.name}`).join('\n')
}

export async function loadIdentities(): Promise<Identity[]> {
  try {
    const raw = JSON.parse(await readFile(file(), 'utf8'))
    if (!Array.isArray(raw)) return []
    return raw
      .filter(
        (i: any) => (i.type === 'user' || i.type === 'agent') && typeof i.name === 'string' && i.name.trim(),
      )
      .map((i: any) => ({ type: i.type as IdentityType, name: i.name.trim() }))
  } catch {
    return []
  }
}

export async function saveIdentity(ident: Identity): Promise<Identity[]> {
  const list = upsertIdentity(await loadIdentities(), ident)
  await mkdir(stateDir(), { recursive: true })
  await writeFile(file(), JSON.stringify(list, null, 2), 'utf8')
  return list
}
