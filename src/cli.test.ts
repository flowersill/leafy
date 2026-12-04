import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import WebSocket from 'ws'
import { buildServer } from './server/app'
import { runCli } from './cli'

const origStateDir = process.env.LEAFY_STATE_DIR
const origDocumentDir = process.env.LEAFY_FILES_DIR

let srv: Awaited<ReturnType<typeof buildServer>>
let port: number
let documents: string

beforeEach(async () => {
  process.env.LEAFY_STATE_DIR = mkdtempSync(join(tmpdir(), 'document-cli-state-'))
  documents = mkdtempSync(join(tmpdir(), 'document-cli-dir-'))
  process.env.LEAFY_FILES_DIR = documents
  srv = await buildServer()
  port = await srv.start(0)
})

afterEach(async () => {
  await srv.fastify.close()
  if (origStateDir === undefined) delete process.env.LEAFY_STATE_DIR
  else process.env.LEAFY_STATE_DIR = origStateDir
  if (origDocumentDir === undefined) delete process.env.LEAFY_FILES_DIR
  else process.env.LEAFY_FILES_DIR = origDocumentDir
})

const capture = async (args: string[]) => {
  const logs: string[] = []
  const orig = console.log
  console.log = (...a: unknown[]) => logs.push(a.map(String).join(' '))
  try {
    await runCli(args)
    return { out: logs.join('\n'), code: 0 }
  } catch (e: any) {
    return { out: logs.join('\n'), code: e.exitCode ?? 1, err: e.message as string }
  } finally {
    console.log = orig
  }
}

it('comment, comments, reply, and resolve via the agent CLI', async () => {
  writeFileSync(join(documents, 'note.md'), '# note\n\nhello world\n')
  const posted = await capture(['comment', 'note', '--on', 'hello world', 'should we expand?'])
  expect(posted.code).toBe(0)
  expect(posted.out).toMatch(/commented [0-9a-f]{8} on "hello world"/)

  const listed = await capture(['comments', 'note'])
  expect(listed.out).toContain('should we expand?')
  expect(listed.out).toContain('agent')
  const id = listed.out.match(/comment ([0-9a-f]{8})/)?.[1]
  expect(id).toBeTruthy()

  const replied = await capture(['reply', 'note', id!, 'yes, add a line'])
  expect(replied.code).toBe(0)
  expect(replied.out).toContain(`replied to ${id}`)

  const resolved = await capture(['resolve', 'note', id!])
  expect(resolved.code).toBe(0)
  expect(resolved.out).toContain(`resolved ${id}`)

  const after = await capture(['comments', 'note'])
  expect(after.out).toBe('no open comments')
})

it('wait prints human edits and a --since hint', async () => {
  writeFileSync(join(documents, 'live.md'), '# live\n')
  const opened = await fetch(`http://127.0.0.1:${port}/api/open`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: join(documents, 'live.md') }),
  })
  const { id } = await opened.json()
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/${id}`)
  await new Promise<void>(res =>
    ws.on('message', d => {
      if (JSON.parse(d.toString()).type === 'init') res()
    }),
  )
  const pending = capture(['wait', 'live', '--timeout', '8', '--since', '0'])
  await new Promise(r => setTimeout(r, 150))
  ws.send(JSON.stringify({ type: 'save', text: '# live\n\nhuman line\n' }))
  const { out, code } = await pending
  expect(code).toBe(0)
  expect(out).toContain('edited the doc')
  expect(out).toContain('--since')
  ws.close()
}, 15000)

it('wait times out with exit 2 when nothing happens', async () => {
  writeFileSync(join(documents, 'quiet.md'), '# quiet\n')
  const { out, code } = await capture(['wait', 'quiet', '--timeout', '1'])
  expect(code).toBe(2)
  expect(out).toContain('no changes within 1s')
}, 10000)

it('list prints live document names and titles; archive and trash are separate', async () => {
  writeFileSync(join(documents, 'alpha.md'), '# Alpha title\n')
  writeFileSync(join(documents, 'beta.md'), '# Beta\n')
  const listed = await capture(['list'])
  expect(listed.code).toBe(0)
  expect(listed.out.split('\n').sort()).toEqual(['alpha\tAlpha title', 'beta\tBeta'])

  expect((await capture(['archive', 'alpha'])).code).toBe(0)
  expect((await capture(['list'])).out).toBe('beta\tBeta')
  expect((await capture(['list', 'archive'])).out).toBe('alpha\tAlpha title')

  expect((await capture(['delete', 'beta'])).code).toBe(0)
  expect((await capture(['list'])).out).toBe('')
  expect((await capture(['list', 'trash'])).out).toBe('beta\tBeta')

  const bad = await capture(['list', 'nope'])
  expect(bad.code).toBe(1)
  expect(bad.err).toMatch(/usage: leafy list/)
})

it('list marks a document open while a browser is connected', async () => {
  writeFileSync(join(documents, 'live.md'), '# live\n')
  const opened = await fetch(`http://127.0.0.1:${port}/api/open`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: join(documents, 'live.md') }),
  })
  const { id } = await opened.json()
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/${id}`)
  await new Promise<void>(res =>
    ws.on('message', d => {
      if (JSON.parse(d.toString()).type === 'init') res()
    }),
  )
  expect((await capture(['list'])).out).toBe('live\tlive\topen')
  ws.close()
})

it('list follows saved document order and puts unknown names first', async () => {
  writeFileSync(join(documents, 'a.md'), '# a\n')
  writeFileSync(join(documents, 'b.md'), '# b\n')
  writeFileSync(join(documents, 'c.md'), '# c\n')
  const put = await fetch(`http://127.0.0.1:${port}/api/documents/order`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ names: ['c', 'a'] }),
  })
  expect(put.status).toBe(200)
  expect((await capture(['list'])).out.split('\n')).toEqual(['b\tb', 'c\tc', 'a\ta'])
})

it('identity saves user and agent names; comments use them', async () => {
  writeFileSync(join(documents, 'note.md'), '# note\n\nhello\n')
  expect((await capture(['identity', 'user', 'reader'])).out).toBe('user\treader')
  expect((await capture(['identity', 'agent', 'reviewer-one'])).out).toBe('agent\treviewer-one')
  const listed = await capture(['identity'])
  expect(listed.out.split('\n')).toEqual(['user\treader', 'agent\treviewer-one'])

  await capture(['comment', 'note', '--on', 'hello', 'a thought'])
  const comments = await capture(['comments', 'note'])
  expect(comments.out).toContain('reviewer-one')
  expect(comments.out).toContain('a thought')

  await capture(['comment', 'note', '--name', 'reviewer-two', 'override'])
  const after = await capture(['comments', 'note'])
  expect(after.out).toContain('reviewer-two')
  expect((await capture(['identity'])).out).toContain('agent\treviewer-two')
})

it('path prints the absolute document file path without creating it', async () => {
  expect((await capture(['path', 'foo'])).out).toBe(join(documents, 'foo.md'))
  expect(existsSync(join(documents, 'foo.md'))).toBe(false)
  const missing = await capture(['path'])
  expect(missing.code).toBe(1)
  expect(missing.err).toMatch(/usage: leafy path/)
})

it('path resolves a unique folder document; duplicate stems error without writing', async () => {
  mkdirSync(join(documents, 'review-folder'))
  writeFileSync(join(documents, 'review-folder', 'folder-check.md'), '# folder-check\n')
  expect((await capture(['path', 'folder-check'])).out).toBe(join(documents, 'review-folder', 'folder-check.md'))
  expect(existsSync(join(documents, 'folder-check.md'))).toBe(false)

  writeFileSync(join(documents, 'dup.md'), '# root\n')
  mkdirSync(join(documents, 'box'))
  writeFileSync(join(documents, 'box', 'dup.md'), '# nested\n')
  const amb = await capture(['path', 'dup'])
  expect(amb.code).toBe(1)
  expect(amb.err).toMatch(/more than one document with that name/)
  expect(existsSync(join(documents, 'dup.md'))).toBe(true)
  expect(existsSync(join(documents, 'box', 'dup.md'))).toBe(true)
})

it('comment and wait use folder bare-name lookup without creating a root duplicate', async () => {
  mkdirSync(join(documents, 'review-folder'))
  writeFileSync(join(documents, 'review-folder', 'folder-check.md'), '# folder-check\n\ntarget quote\n')
  const posted = await capture(['comment', 'folder-check', '--on', 'target quote', 'look here?'])
  expect(posted.code).toBe(0)
  expect(posted.out).toMatch(/commented [0-9a-f]{8} on "target quote"/)
  expect(existsSync(join(documents, 'folder-check.md'))).toBe(false)

  const pending = capture(['wait', 'folder-check', '--timeout', '8', '--since', '0'])
  await new Promise(r => setTimeout(r, 150))
  const opened = await fetch(`http://127.0.0.1:${port}/api/open`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: join(documents, 'review-folder', 'folder-check.md') }),
  })
  const { id } = await opened.json()
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/${id}`)
  await new Promise<void>(res =>
    ws.on('message', d => {
      if (JSON.parse(d.toString()).type === 'init') res()
    }),
  )
  ws.send(JSON.stringify({ type: 'save', text: '# folder-check\n\ntarget quote\n\nhuman edit\n' }))
  const waited = await pending
  expect(waited.code).toBe(0)
  expect(waited.out).toContain('edited the doc')
  expect(existsSync(join(documents, 'folder-check.md'))).toBe(false)
  ws.close()
}, 15000)

it('list keeps bare names for root rows and absolute paths for nested rows', async () => {
  writeFileSync(join(documents, 'root.md'), '# Root\n')
  mkdirSync(join(documents, 'alpha'))
  mkdirSync(join(documents, 'beta'))
  writeFileSync(join(documents, 'alpha', 'twin.md'), '# Twin A\n')
  writeFileSync(join(documents, 'beta', 'twin.md'), '# Twin B\n')
  const listed = await capture(['list'])
  expect(listed.code).toBe(0)
  const lines = listed.out.split('\n').sort()
  expect(lines).toContain('root\tRoot')
  expect(lines).toContain(`${join(documents, 'alpha', 'twin.md')}\tTwin A`)
  expect(lines).toContain(`${join(documents, 'beta', 'twin.md')}\tTwin B`)

  const aPath = join(documents, 'alpha', 'twin.md')
  const bPath = join(documents, 'beta', 'twin.md')
  expect((await capture(['path', aPath])).out).toBe(aPath)
  expect((await capture(['path', bPath])).out).toBe(bPath)
  expect((await capture(['comment', aPath, 'from alpha'])).code).toBe(0)
  expect((await capture(['comment', bPath, 'from beta'])).code).toBe(0)
  expect((await capture(['comments', aPath])).out).toContain('from alpha')
  expect((await capture(['comments', bPath])).out).toContain('from beta')
  expect(existsSync(join(documents, 'twin.md'))).toBe(false)
})

it('list emits absolute paths for root+folder stem twins; selectors roundtrip; bare dup errors without writes', async () => {
  const rootDup = join(documents, 'dup.md')
  const folderDup = join(documents, 'box', 'dup.md')
  const uniqueRoot = join(documents, 'solo.md')
  writeFileSync(rootDup, '# Root Dup\n')
  mkdirSync(join(documents, 'box'))
  writeFileSync(folderDup, '# Folder Dup\n')
  writeFileSync(uniqueRoot, '# Solo\n')

  const listed = await capture(['list'])
  expect(listed.code).toBe(0)
  const lines = listed.out.split('\n').sort()
  expect(lines).toContain('solo\tSolo')
  expect(lines).toContain(`${rootDup}\tRoot Dup`)
  expect(lines).toContain(`${folderDup}\tFolder Dup`)
  expect(lines.some(l => l.startsWith('dup\t'))).toBe(false)

  expect((await capture(['path', rootDup])).out).toBe(rootDup)
  expect((await capture(['path', folderDup])).out).toBe(folderDup)
  expect((await capture(['comment', rootDup, 'root twin note'])).code).toBe(0)
  expect((await capture(['comment', folderDup, 'folder twin note'])).code).toBe(0)
  expect((await capture(['comments', rootDup])).out).toContain('root twin note')
  expect((await capture(['comments', folderDup])).out).toContain('folder twin note')

  const ambPath = await capture(['path', 'dup'])
  expect(ambPath.code).toBe(1)
  expect(ambPath.err).toMatch(/more than one document with that name/)
  const ambComment = await capture(['comment', 'dup', 'should not land'])
  expect(ambComment.code).toBe(1)
  expect(ambComment.err).toMatch(/more than one document with that name/)
  expect(readFileSync(rootDup, 'utf8')).toBe('# Root Dup\n')
  expect(readFileSync(folderDup, 'utf8')).toBe('# Folder Dup\n')
  expect(existsSync(join(documents, 'dup.md'))).toBe(true)

  // unique root keeps bare name; title and open columns unchanged
  const opened = await fetch(`http://127.0.0.1:${port}/api/open`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: uniqueRoot }),
  })
  const { id } = await opened.json()
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/${id}`)
  await new Promise<void>(res =>
    ws.on('message', d => {
      if (JSON.parse(d.toString()).type === 'init') res()
    }),
  )
  const withOpen = await capture(['list'])
  expect(withOpen.out.split('\n')).toContain('solo\tSolo\topen')
  ws.close()
})

it('list archive and trash still use bare-name first columns', async () => {
  writeFileSync(join(documents, 'gone.md'), '# Gone\n')
  expect((await capture(['archive', 'gone'])).code).toBe(0)
  expect((await capture(['list', 'archive'])).out).toBe('gone\tGone')
  writeFileSync(join(documents, 'junk.md'), '# Junk\n')
  expect((await capture(['delete', 'junk'])).code).toBe(0)
  expect((await capture(['list', 'trash'])).out).toBe('junk\tJunk')
})

it('archive, unarchive, delete, restore, and empty-trash via the agent CLI', async () => {
  writeFileSync(join(documents, 'foo.md'), '# foo\n')
  expect((await capture(['archive', 'foo'])).out).toBe('archived foo')
  expect(existsSync(join(documents, 'archive', 'foo.md'))).toBe(true)
  expect(existsSync(join(documents, 'foo.md'))).toBe(false)

  expect((await capture(['unarchive', 'foo'])).out).toBe('unarchived foo')
  expect(existsSync(join(documents, 'foo.md'))).toBe(true)

  expect((await capture(['delete', 'foo'])).out).toBe('deleted foo')
  expect(existsSync(join(documents, 'trash', 'foo.md'))).toBe(true)
  expect(readFileSync(join(documents, 'trash', 'foo.md'), 'utf8')).toContain('# foo')

  expect((await capture(['restore', 'foo'])).out).toBe('restored foo')
  expect(existsSync(join(documents, 'foo.md'))).toBe(true)

  await capture(['delete', 'foo'])
  const emptied = await capture(['empty-trash'])
  expect(emptied.out).toBe('emptied trash (1)')
  expect(existsSync(join(documents, 'trash', 'foo.md'))).toBe(false)
})
