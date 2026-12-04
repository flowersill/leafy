import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { atomicWrite } from './atomicWrite'
import { documentDir } from './paths'
import { DEFAULT_THEME, parseTheme, type Theme } from '../shared/theme'

export const themePath = (dir = documentDir()) => join(dir, 'theme.json')

export async function loadTheme(dir = documentDir()): Promise<Theme> {
  return parseTheme(await readFile(themePath(dir), 'utf8'))
}

export async function ensureTheme(dir = documentDir()): Promise<Theme> {
  try {
    return await loadTheme(dir)
  } catch {
    await mkdir(dir, { recursive: true })
    await atomicWrite(themePath(dir), JSON.stringify(DEFAULT_THEME, null, 2) + '\n')
    return DEFAULT_THEME
  }
}

export async function saveTheme(theme: Theme, dir = documentDir()): Promise<Theme> {
  const parsed = parseTheme(JSON.stringify(theme))
  await mkdir(dir, { recursive: true })
  await atomicWrite(themePath(dir), JSON.stringify(parsed, null, 2) + '\n')
  return parsed
}
