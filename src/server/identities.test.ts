import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { currentName, loadIdentities, saveIdentity, upsertIdentity } from './identities'

it('user identity replaces the previous user; agents accumulate and last is current', () => {
  let list = upsertIdentity([], { type: 'user', name: 'reader' })
  list = upsertIdentity(list, { type: 'agent', name: 'reviewer-one' })
  list = upsertIdentity(list, { type: 'agent', name: 'reviewer-two' })
  list = upsertIdentity(list, { type: 'user', name: 'Sam' })
  expect(list).toEqual([
    { type: 'user', name: 'Sam' },
    { type: 'agent', name: 'reviewer-one' },
    { type: 'agent', name: 'reviewer-two' },
  ])
  expect(currentName(list, 'user', 'user')).toBe('Sam')
  expect(currentName(list, 'agent', 'agent')).toBe('reviewer-two')
})

it('falls back when none saved', () => {
  expect(currentName([], 'user', 'user')).toBe('user')
  expect(currentName([], 'agent', 'agent')).toBe('agent')
})

it('persists across loads', async () => {
  process.env.LEAFY_STATE_DIR = mkdtempSync(join(tmpdir(), 'ident-'))
  await saveIdentity({ type: 'user', name: 'reader' })
  await saveIdentity({ type: 'agent', name: 'reviewer-one' })
  expect(await loadIdentities()).toEqual([
    { type: 'user', name: 'reader' },
    { type: 'agent', name: 'reviewer-one' },
  ])
})
