import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { existsSync } from 'node:fs'
import { documentDir, stateDir } from './paths'

const origStateDir = process.env.LEAFY_STATE_DIR
const origFilesDir = process.env.LEAFY_FILES_DIR

afterEach(() => {
  if (origStateDir === undefined) delete process.env.LEAFY_STATE_DIR
  else process.env.LEAFY_STATE_DIR = origStateDir
  if (origFilesDir === undefined) delete process.env.LEAFY_FILES_DIR
  else process.env.LEAFY_FILES_DIR = origFilesDir
})

it('defaults state dir to the package .leafy', () => {
  delete process.env.LEAFY_STATE_DIR
  const d = stateDir()
  expect(d.endsWith(join('.leafy')) || d.endsWith('.leafy')).toBe(true)
  // It must live inside the repo, not in the user's home directory root.
  expect(existsSync(join(d, '..', 'package.json'))).toBe(true)
  expect(d).not.toBe(join(homedir(), '.leafy'))
})

it('honors LEAFY_STATE_DIR', () => {
  process.env.LEAFY_STATE_DIR = '/tmp/document-state'
  expect(stateDir()).toBe('/tmp/document-state')
})

it('defaults the Markdown library to files beside the package state', () => {
  delete process.env.LEAFY_FILES_DIR
  delete process.env.LEAFY_STATE_DIR
  expect(documentDir()).toBe(join(stateDir(), '..', 'files'))
})

it('honors LEAFY_FILES_DIR', () => {
  process.env.LEAFY_FILES_DIR = '/tmp/files-lib'
  expect(documentDir()).toBe(resolve('/tmp/files-lib'))
})

it('resolves a relative LEAFY_FILES_DIR from the working directory', () => {
  process.env.LEAFY_FILES_DIR = '.files-test'
  expect(documentDir()).toBe(resolve('.files-test'))
})
