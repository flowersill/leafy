import os from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { existsSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/**
 * The package root, found by walking up from this module until a directory
 * contains package.json. Built output puts us in <root>/dist, source under
 * <root>/src/server, so the walk has to be relative rather than a fixed `..`.
 *
 * Resolving this way keeps the CLI and the detached server child in agreement
 * even when `leafy` is invoked from an unrelated working directory.
 */
const packageRoot = (): string => {
  let dir = dirname(fileURLToPath(import.meta.url))
  for (let i = 0; i < 10; i++) {
    if (existsSync(join(dir, 'package.json'))) return dir
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  // Fallback: the historical behaviour, if the walk ever fails.
  return os.homedir()
}

/**
 * State lives in the repo at .leafy/ and is gitignored, so a checkout carries
 * its own history, comments and identities instead of sharing one global dir.
 */
export const stateDir = () => process.env.LEAFY_STATE_DIR || join(packageRoot(), '.leafy')

/**
 * The Markdown library defaults to the checkout’s gitignored files/ directory.
 */
export const documentDir = () =>
  resolve(process.env.LEAFY_FILES_DIR || join(packageRoot(), 'files'))

export const historyDir = (docId: string) => {
  const d = join(stateDir(), 'history', docId)
  mkdirSync(d, { recursive: true })
  return d
}
