import { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import WebSocket from 'ws'
import { buildServer } from './app'

const once = (ws: WebSocket, pred: (m: any) => boolean) =>
  new Promise<any>(res =>
    ws.on('message', d => {
      const m = JSON.parse(d.toString())
      if (pred(m)) res(m)
    }),
  )

const origStateDir = process.env.LEAFY_STATE_DIR
const origDocumentDir = process.env.LEAFY_FILES_DIR

let srv: Awaited<ReturnType<typeof buildServer>>
let port: number
let dir: string

beforeEach(async () => {
  process.env.LEAFY_STATE_DIR = mkdtempSync(join(tmpdir(), 'document-state-'))
  process.env.LEAFY_FILES_DIR = mkdtempSync(join(tmpdir(), 'documents-lib-'))
  dir = mkdtempSync(join(tmpdir(), 'document-docs-'))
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

const openDoc = async (text: string) => {
  const p = join(dir, 'a.md')
  writeFileSync(p, text)
  const r = await fetch(`http://localhost:${port}/api/open`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: p }),
  })
  return { p, id: (await r.json()).id }
}

it('init carries file text; external write broadcasts patch', async () => {
  const { p, id } = await openDoc('# One\n')
  const ws = new WebSocket(`ws://localhost:${port}/ws/${id}`)
  const init = await once(ws, m => m.type === 'init')
  expect(init.text).toBe('# One\n')
  writeFileSync(p, '# One\n\nagent line\n')
  const patch = await once(ws, m => m.type === 'patch')
  expect(patch.source).toBe('external')
  expect(patch.fullText).toContain('agent line')
  ws.close()
}, 10000)

it('client save lands on disk and does not echo back to sender', async () => {
  const { p, id } = await openDoc('start\n')
  const ws = new WebSocket(`ws://localhost:${port}/ws/${id}`)
  await once(ws, m => m.type === 'init')
  const msgs: any[] = []
  ws.on('message', d => msgs.push(JSON.parse(d.toString())))
  ws.send(JSON.stringify({ type: 'save', text: 'start\nsaved by human\n' }))
  await once(ws, m => m.type === 'saved')
  await new Promise(r => setTimeout(r, 400))
  expect(readFileSync(p, 'utf8')).toBe('start\nsaved by human\n')
  expect(msgs.filter(m => m.type === 'patch')).toHaveLength(0)
  ws.close()
}, 10000)

it('listens on 0.0.0.0', () => {
  const addr = srv.fastify.server.address()
  expect(addr).toEqual(expect.objectContaining({ address: '0.0.0.0' }))
})

it('restore endpoint reverts the file', async () => {
  const { p, id } = await openDoc('v1\n')
  const ws = new WebSocket(`ws://localhost:${port}/ws/${id}`)
  await once(ws, m => m.type === 'init')
  ws.send(JSON.stringify({ type: 'save', text: 'v2\n' }))
  await once(ws, m => m.type === 'saved')
  const hist = await (await fetch(`http://localhost:${port}/api/docs/${id}/history`)).json()
  expect(hist.length).toBeGreaterThan(0)
  await fetch(`http://localhost:${port}/api/docs/${id}/restore`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ file: hist[0].file }),
  })
  expect(readFileSync(p, 'utf8')).toBe('v1\n')
  ws.close()
}, 10000)

it('GET /api/documents lists LEAFY_FILES_DIR and POST creates then opens', async () => {
  process.env.LEAFY_FILES_DIR = mkdtempSync(join(tmpdir(), 'documents-api-'))
  const created = await fetch(`http://localhost:${port}/api/documents`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'hello' }),
  })
  expect(created.status).toBe(200)
  const { id } = (await created.json()) as { id: string }
  expect(id).toBeTruthy()
  const listed = await (await fetch(`http://localhost:${port}/api/documents`)).json()
  expect(listed).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ name: 'hello.md', title: 'hello', active: false }),
    ]),
  )
})

it('POST /api/documents rejects path-like names', async () => {
  process.env.LEAFY_FILES_DIR = mkdtempSync(join(tmpdir(), 'documents-api-'))
  const r = await fetch(`http://localhost:${port}/api/documents`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: '../x' }),
  })
  expect(r.status).toBe(400)
})

it('active is true only while a websocket is connected', async () => {
  const abs = mkdtempSync(join(tmpdir(), 'documents-api-'))
  process.env.LEAFY_FILES_DIR = relative(process.cwd(), abs)
  const created = await fetch(`http://localhost:${port}/api/documents`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'live' }),
  })
  const { id } = (await created.json()) as { id: string }
  const ws = new WebSocket(`ws://localhost:${port}/ws/${id}`)
  await once(ws, m => m.type === 'init')
  const live = await (await fetch(`http://localhost:${port}/api/documents`)).json()
  expect(live.find((s: any) => s.name === 'live.md').active).toBe(true)
  const closed = new Promise<void>(r => ws.once('close', () => r()))
  ws.close()
  await closed
  const after = await (await fetch(`http://localhost:${port}/api/documents`)).json()
  expect(after.find((s: any) => s.name === 'live.md').active).toBe(false)
}, 10000)

it('creates default theme.json and round-trips PUT', async () => {
  const g = await fetch(`http://localhost:${port}/api/theme`)
  const theme = await g.json()
  expect(theme.font.ui).toBe('Public Sans')
  expect(existsSync(join(process.env.LEAFY_FILES_DIR!, 'theme.json'))).toBe(true)
  const put = await fetch(`http://localhost:${port}/api/theme`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...theme, scheme: 'dark' }),
  })
  expect(put.status).toBe(200)
  expect(((await (await fetch(`http://localhost:${port}/api/theme`)).json()) as any).scheme).toBe('dark')
})

it('PUT invalid theme is 400', async () => {
  const r = await fetch(`http://localhost:${port}/api/theme`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ scheme: 'dark' }),
  })
  expect(r.status).toBe(400)
})

it('PUT theme broadcasts to open sockets', async () => {
  const { id } = await openDoc('# T\n')
  const ws = new WebSocket(`ws://localhost:${port}/ws/${id}`)
  await once(ws, m => m.type === 'init')
  const theme = await (await fetch(`http://localhost:${port}/api/theme`)).json()
  const pending = once(ws, m => m.type === 'theme')
  await fetch(`http://localhost:${port}/api/theme`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...theme, scheme: 'dark' }),
  })
  expect((await pending).theme.scheme).toBe('dark')
  ws.close()
}, 10000)

it('archives, restores, and empties trash over HTTP', async () => {
  const created = await fetch(`http://localhost:${port}/api/documents`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'a' }),
  })
  expect(created.status).toBe(200)
  const arch = await fetch(`http://localhost:${port}/api/documents/a/archive`, { method: 'POST' })
  expect(arch.status).toBe(200)
  expect((await (await fetch(`http://localhost:${port}/api/documents`)).json()).map((s: any) => s.name)).not.toContain('a.md')
  expect((await (await fetch(`http://localhost:${port}/api/documents/archive`)).json()).map((s: any) => s.name)).toEqual(['a.md'])
  expect((await fetch(`http://localhost:${port}/api/documents/a/unarchive`, { method: 'POST' })).status).toBe(200)
  expect((await fetch(`http://localhost:${port}/api/documents/a/delete`, { method: 'POST' })).status).toBe(200)
  expect((await (await fetch(`http://localhost:${port}/api/documents/trash`)).json()).map((s: any) => s.name)).toEqual(['a.md'])
  expect((await fetch(`http://localhost:${port}/api/documents/a/restore`, { method: 'POST' })).status).toBe(200)
  mkdirSync(join(process.env.LEAFY_FILES_DIR!, 'archive'), { recursive: true })
  writeFileSync(join(process.env.LEAFY_FILES_DIR!, 'archive', 'a.md'), '# clash\n')
  expect((await fetch(`http://localhost:${port}/api/documents/a/archive`, { method: 'POST' })).status).toBe(409)
  await fetch(`http://localhost:${port}/api/documents/a/delete`, { method: 'POST' })
  const emptied = await (await fetch(`http://localhost:${port}/api/documents/trash/empty`, { method: 'POST' })).json()
  expect(emptied.deleted).toBe(1)
})

it('deletes documents with the same name in different folders', async () => {
  const root = process.env.LEAFY_FILES_DIR!
  mkdirSync(join(root, 'test'), { recursive: true })
  writeFileSync(join(root, 'test.md'), '# root\n')
  writeFileSync(join(root, 'test', 'test.md'), '# folder\n')

  expect((await fetch(`http://localhost:${port}/api/documents/test/delete?folder=`, { method: 'POST' })).status).toBe(200)
  expect((await fetch(`http://localhost:${port}/api/documents/test/delete?folder=test`, { method: 'POST' })).status).toBe(200)

  expect((await (await fetch(`http://localhost:${port}/api/documents`)).json()).filter((s: any) => s.name === 'test.md')).toHaveLength(0)
  expect((await (await fetch(`http://localhost:${port}/api/documents/trash`)).json()).map((s: any) => s.name).sort())
    .toEqual(['test (2).md', 'test.md'])
})

it('rejects paths outside live documents when deleting', async () => {
  const root = process.env.LEAFY_FILES_DIR!
  mkdirSync(join(root, 'trash'), { recursive: true })
  writeFileSync(join(root, 'trash', 'a.md'), 'keep')
  const path = encodeURIComponent(join(root, 'trash', 'a.md'))
  const response = await fetch(`http://localhost:${port}/api/documents/a/delete?path=${path}`, { method: 'POST' })
  expect(response.ok).toBe(false)
  expect(readFileSync(join(root, 'trash', 'a.md'), 'utf8')).toBe('keep')
})

it('POST /api/documents/:name/tags writes frontmatter', async () => {
  await fetch(`http://localhost:${port}/api/documents`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'tagged' }),
  })
  const r = await fetch(`http://localhost:${port}/api/documents/tagged/tags`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ tag: 'draft' }),
  })
  expect(r.status).toBe(200)
  expect(await r.json()).toEqual({ tags: ['draft'] })
  const listed = await (await fetch(`http://localhost:${port}/api/documents`)).json()
  expect(listed.find((s: any) => s.name === 'tagged.md').tags).toEqual(['draft'])
})

it('PUT /api/docs/:id/file renames a live document and keeps the id', async () => {
  const created = await fetch(`http://localhost:${port}/api/documents`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'old' }),
  })
  const { id } = (await created.json()) as { id: string }
  const ws = new WebSocket(`ws://localhost:${port}/ws/${id}`)
  const msgs: any[] = []
  ws.on('message', d => msgs.push(JSON.parse(d.toString())))
  await once(ws, m => m.type === 'init')

  const r = await fetch(`http://localhost:${port}/api/docs/${id}/file`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'new' }),
  })
  expect(r.status).toBe(200)
  const body = await r.json()
  expect(body.id).toBe(id)
  expect(body.file).toBe('new.md')
  expect(body.path).toBe(join(process.env.LEAFY_FILES_DIR!, 'new.md'))
  expect(existsSync(join(process.env.LEAFY_FILES_DIR!, 'new.md'))).toBe(true)
  expect(existsSync(join(process.env.LEAFY_FILES_DIR!, 'old.md'))).toBe(false)

  await new Promise(res => setTimeout(res, 400))
  expect(msgs.some(m => m.type === 'file-missing')).toBe(false)

  const opened = await fetch(`http://localhost:${port}/api/open`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: body.path }),
  })
  expect((await opened.json()).id).toBe(id)

  ws.send(JSON.stringify({ type: 'save', text: '# New\n\nstill here\n' }))
  await once(ws, m => m.type === 'saved')
  expect(readFileSync(body.path, 'utf8')).toContain('still here')
  ws.close()
})

it('GET /api/documents omits archive, trash, and theme.json', async () => {
  const document = process.env.LEAFY_FILES_DIR!
  writeFileSync(join(document, 'live.md'), '# live\n')
  mkdirSync(join(document, 'archive'), { recursive: true })
  writeFileSync(join(document, 'archive', 'old.md'), '# old\n')
  mkdirSync(join(document, 'trash'), { recursive: true })
  writeFileSync(join(document, 'trash', 'gone.md'), '# gone\n')
  const listed = await (await fetch(`http://localhost:${port}/api/documents`)).json()
  expect(listed.map((s: any) => s.name)).toEqual(['live.md'])
})

it('document file ops reject invalid names', async () => {
  const r = await fetch(`http://localhost:${port}/api/documents/foo..bar/archive`, { method: 'POST' })
  expect(r.status).toBe(400)
})

const foldersApi = (method: 'POST' | 'PATCH' | 'DELETE', name?: string, next?: string) =>
  srv.fastify.inject({
    method,
    url: name === undefined ? '/api/folders' : `/api/folders/${encodeURIComponent(name)}`,
    ...(next === undefined ? {} : { payload: { name: next } }),
  })

it('keeps a custom folder order across renames and removals, with new folders at the end', async () => {
  const root = process.env.LEAFY_FILES_DIR!
  const list = async () => (await srv.fastify.inject('/api/folders')).json()
  for (const name of ['notes.md', 'drafts', 'ideas', 'archive', 'trash']) mkdirSync(join(root, name))
  expect(await list()).toEqual(['drafts', 'ideas', 'notes.md'])
  const names = ['notes.md', 'ideas', 'drafts']
  const result = await srv.fastify.inject({ method: 'PUT', url: '/api/folders/order', payload: { names } })
  expect(result.statusCode).toBe(200)
  expect(await list()).toEqual(names)

  expect((await foldersApi('PATCH', 'notes.md', 'writing')).statusCode).toBe(200)
  expect((await foldersApi('DELETE', 'ideas')).statusCode).toBe(200)
  mkdirSync(join(root, 'ideas'))
  mkdirSync(join(root, 'books'))
  expect(await list()).toEqual(['writing', 'drafts', 'books', 'ideas'])
})

it('rejects duplicate or stale folder lists without overwriting the saved order', async () => {
  const save = (names: string[]) => srv.fastify.inject({ method: 'PUT', url: '/api/folders/order', payload: { names } })
  await foldersApi('POST', undefined, 'a')
  await foldersApi('POST', undefined, 'b')
  expect((await save(['b', 'a'])).statusCode).toBe(200)
  expect((await save(['a', 'a'])).statusCode).toBe(400)
  expect((await save(['a', 'missing'])).statusCode).toBe(409)
  await foldersApi('POST', undefined, 'c')
  expect((await save(['a', 'b'])).statusCode).toBe(409)
  expect((await srv.fastify.inject('/api/folders')).json()).toEqual(['b', 'a', 'c'])
})

it('creates and renames a folder with its documents, rejecting an existing destination', async () => {
  const root = process.env.LEAFY_FILES_DIR!
  expect((await foldersApi('POST', undefined, 'drafts')).statusCode).toBe(200)
  expect((await foldersApi('POST', undefined, 'drafts')).statusCode).toBe(409)
  writeFileSync(join(root, 'drafts', 'note.md'), '# Note')
  mkdirSync(join(root, 'taken'))
  expect((await foldersApi('PATCH', 'drafts', 'taken')).statusCode).toBe(409)
  expect((await foldersApi('PATCH', 'drafts', 'review notes')).statusCode).toBe(200)
  expect(existsSync(join(root, 'drafts'))).toBe(false)
  expect(readFileSync(join(root, 'review notes', 'note.md'), 'utf8')).toBe('# Note')
})

it('removes an empty folder and moves all documents out of a populated folder', async () => {
  const root = process.env.LEAFY_FILES_DIR!
  mkdirSync(join(root, 'empty'))
  mkdirSync(join(root, 'drafts'))
  writeFileSync(join(root, 'drafts', 'a.md'), 'first')
  writeFileSync(join(root, 'drafts', 'b.md'), 'second')
  expect((await foldersApi('DELETE', 'empty')).statusCode).toBe(200)
  const stale = await srv.fastify.inject({ method: 'DELETE', url: '/api/folders/drafts?count=1' })
  expect(stale.statusCode).toBe(409)
  expect(existsSync(join(root, 'a.md'))).toBe(false)
  const result = await srv.fastify.inject({ method: 'DELETE', url: '/api/folders/drafts?count=2' })
  expect(result.statusCode).toBe(200)
  expect(existsSync(join(root, 'empty'))).toBe(false)
  expect(existsSync(join(root, 'drafts'))).toBe(false)
  expect(readFileSync(join(root, 'a.md'), 'utf8')).toBe('first')
  expect(readFileSync(join(root, 'b.md'), 'utf8')).toBe('second')
})

it('refuses to remove a folder if any document collides with a root file', async () => {
  const root = process.env.LEAFY_FILES_DIR!
  mkdirSync(join(root, 'drafts'))
  writeFileSync(join(root, 'drafts', 'a.md'), 'can move')
  writeFileSync(join(root, 'drafts', 'z.md'), 'folder copy')
  writeFileSync(join(root, 'z.md'), 'root copy')
  expect((await foldersApi('DELETE', 'drafts')).statusCode).toBe(409)
  expect(existsSync(join(root, 'a.md'))).toBe(false)
  expect(readFileSync(join(root, 'drafts', 'a.md'), 'utf8')).toBe('can move')
  expect(readFileSync(join(root, 'drafts', 'z.md'), 'utf8')).toBe('folder copy')
  expect(readFileSync(join(root, 'z.md'), 'utf8')).toBe('root copy')
})

it('rejects reserved or invalid names for folder creation, rename, and removal', async () => {
  const root = process.env.LEAFY_FILES_DIR!
  mkdirSync(join(root, 'drafts'))
  mkdirSync(join(root, 'archive'), { recursive: true })
  mkdirSync(join(root, 'trash'), { recursive: true })
  for (const name of ['archive', 'trash', 'Archive', 'bad/name', 'bad..name']) {
    expect((await foldersApi('POST', undefined, name)).statusCode).toBe(400)
    expect((await foldersApi('PATCH', 'drafts', name)).statusCode).toBe(400)
    expect((await foldersApi('PATCH', name, 'other')).statusCode).toBe(400)
    expect((await foldersApi('DELETE', name)).statusCode).toBe(400)
  }
  expect(existsSync(join(root, 'archive'))).toBe(true)
  expect(existsSync(join(root, 'trash'))).toBe(true)
})
