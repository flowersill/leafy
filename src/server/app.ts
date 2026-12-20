import Fastify from 'fastify'
import websocket from '@fastify/websocket'
import fastifyStatic from '@fastify/static'
import chokidar, { type FSWatcher } from 'chokidar'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync, mkdirSync } from 'node:fs'
import { join, dirname, basename, resolve, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { WebSocket } from 'ws'
import { DocRegistry, type Doc } from './registry'
import { handleClientSave, handleExternalChange } from './sync'
import { listSnapshots, readSnapshot } from './history'
import { documentDir, stateDir } from './paths'
import { docIdForPath } from '../shared/hash'
import { createDocumentFile, listDocuments } from './documents'
import { EventLog } from './events'
import { CommentStore } from './comments'
import { summarizeDiff } from './diffSummary'
import type { ClientMsg } from '../shared/protocol'
import type { Theme } from '../shared/theme'
import { DEFAULT_THEME } from '../shared/theme'
import { ensureTheme, loadTheme, saveTheme, themePath } from './themeStore'
import {
  archiveDir,
  createFolder,
  deleteFolder,
  renameFolder,
  normalizeFolderName,
  emptyTrash,
  freeDocumentPath,
  listFolders,
  listDocumentFolder,
  livePath,
  moveLiveDocument,
  resolveLiveDocument,
  moveDocument,
  resolveLiveDocumentPath,
  DocumentFileError,
  trashDir,
  addTagToLiveDocument,
} from './documentFiles'
import { normalizeDocumentName } from './documentPath'
import { loadOrder, saveOrder } from './documentOrderStore'
import { orderedFolders, saveFolderOrder, updateFolderOrder } from './folderOrderStore'
import { currentName, loadIdentities, saveIdentity, type IdentityType } from './identities'

export async function buildServer() {
  const fastify = Fastify({ logger: false })
  const registry = new DocRegistry()
  const sockets = new Map<string, Set<WebSocket>>()
  const watchers = new Map<string, FSWatcher>()
  const ignoreUnlink = new Set<string>()
  const events = new EventLog()
  const comments = new CommentStore()

  const send = (ws: WebSocket, msg: unknown) => {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg))
  }
  const broadcast = (docId: string, msg: unknown, except?: WebSocket) => {
    for (const ws of sockets.get(docId) ?? []) if (ws !== except) send(ws, msg)
  }
  const broadcastAll = (msg: unknown) => {
    for (const set of sockets.values()) for (const ws of set) send(ws, msg)
  }

  let lastGood = DEFAULT_THEME
  let themeWatcher: FSWatcher | undefined

  // Keep saves and library mutations ordered while folder paths are changing.
  let libraryQueue: Promise<unknown> = Promise.resolve()
  const inLibraryOrder = <T>(work: () => Promise<T>): Promise<T> => {
    const result = libraryQueue.then(work)
    libraryQueue = result.catch(() => {})
    return result
  }

  const runMove = async (reply: { code: (n: number) => { send: (b: unknown) => unknown } }, fn: () => Promise<void>) => {
    try {
      await inLibraryOrder(fn)
      return { ok: true }
    } catch (e: any) {
      if (e instanceof DocumentFileError) return reply.code(e.status).send({ error: e.message })
      return reply.code(400).send({ error: e.message })
    }
  }

  // Resolves once the watcher is actually ready: /api/open must not return
  // while there is still a window where an agent's write goes unseen.
  const watchDoc = (doc: Doc): Promise<void> => {
    if (watchers.has(doc.id)) return Promise.resolve()
    const w = chokidar.watch(doc.path, {
      ignoreInitial: true,
      awaitWriteFinish: { stabilityThreshold: 150, pollInterval: 20 },
    })
    w.on('change', async () => {
      try {
        const text = await readFile(doc.path, 'utf8')
        const msg = await handleExternalChange(doc, text)
        if (msg) broadcast(doc.id, msg)
      } catch {
        // transient read error; the next change event retries
      }
    })
    w.on('unlink', () => {
      if (ignoreUnlink.has(doc.id)) return
      broadcast(doc.id, { type: 'file-missing' })
    })
    watchers.set(doc.id, w)
    return new Promise(res => w.once('ready', () => res()))
  }

  async function changeFolderPaths(from: string, to: string, change: () => Promise<unknown>) {
    const docs = registry.all().filter(doc => doc.path.startsWith(from + sep) && existsSync(doc.path))
    try {
      for (const doc of docs) {
        ignoreUnlink.add(doc.id)
        await watchers.get(doc.id)?.close()
        watchers.delete(doc.id)
      }
      await change()
      try {
        await registry.movePaths(docs.map(doc => ({ doc, path: join(to, relative(from, doc.path)) })))
      } finally {
        for (const doc of docs) broadcast(doc.id, { type: 'path', path: doc.path })
      }
    } finally {
      for (const doc of docs) {
        ignoreUnlink.delete(doc.id)
        await watchDoc(doc)
      }
    }
  }

  await fastify.register(websocket)

  const publicDir = join(dirname(fileURLToPath(import.meta.url)), 'public')
  if (existsSync(publicDir)) {
    await fastify.register(fastifyStatic, { root: publicDir })
    fastify.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !req.url.startsWith('/api') && !req.url.startsWith('/ws'))
        return reply.type('text/html').sendFile('index.html')
      reply.code(404).send({ error: 'not found' })
    })
  }

  fastify.get('/api/health', async () => ({ ok: true, pid: process.pid }))

  fastify.get('/api/theme', async () => {
    try {
      lastGood = await loadTheme()
    } catch {
      // keep lastGood
    }
    return lastGood
  })

  fastify.put('/api/theme', async (req, reply) => {
    try {
      lastGood = await saveTheme(req.body as Theme)
      broadcastAll({ type: 'theme', theme: lastGood })
      return lastGood
    } catch (e: any) {
      return reply.code(400).send({ error: e.message })
    }
  })

  fastify.get('/api/documents', async () => {
    const isActive = (absPath: string) => {
      const doc = registry.byPath(absPath)
      return (sockets.get(doc?.id ?? docIdForPath(resolve(absPath)))?.size ?? 0) > 0
    }
    return listDocuments(documentDir(), isActive)
  })

  fastify.get('/api/folders', async () => orderedFolders())

  fastify.put<{ Body: { names?: string[] } }>('/api/folders/order', async (req, reply) => inLibraryOrder(async () => {
    const names = req.body?.names
    if (!Array.isArray(names) || names.some(name => typeof name !== 'string') || new Set(names).size !== names.length)
      return reply.code(400).send({ error: 'unique folder names required' })
    const folders = new Set(await listFolders())
    if (names.length !== folders.size || names.some(name => !folders.has(name)))
      return reply.code(409).send({ error: 'The folder list changed. Try reordering again.' })
    await saveFolderOrder(names)
    return { names }
  }))

  fastify.post<{ Body: { name?: string } }>('/api/folders', async (req, reply) => {
    try {
      const name = await inLibraryOrder(() => createFolder(req.body?.name ?? ''))
      return { name }
    } catch (e: any) {
      if (e instanceof DocumentFileError) return reply.code(e.status).send({ error: e.message })
      return reply.code(400).send({ error: e.message })
    }
  })

  fastify.patch<{ Params: { name: string }; Body: { name?: string } }>('/api/folders/:name', async (req, reply) =>
    runMove(reply, async () => {
      const from = normalizeFolderName(req.params.name)
      const to = normalizeFolderName(req.body?.name ?? '')
      const root = documentDir()
      await changeFolderPaths(join(root, from), join(root, to), () => renameFolder(from, to, root))
      await updateFolderOrder(from, to)
    }),
  )

  fastify.delete<{ Params: { name: string }; Querystring: { count?: string } }>('/api/folders/:name', async (req, reply) =>
    runMove(reply, async () => {
      const name = normalizeFolderName(req.params.name)
      const count = req.query.count === undefined ? undefined : Number(req.query.count)
      if (count !== undefined && (!Number.isSafeInteger(count) || count < 0)) {
        throw new DocumentFileError(400, 'invalid document count')
      }
      const root = documentDir()
      await changeFolderPaths(join(root, name), root, () => deleteFolder(name, count, root))
      await updateFolderOrder(name)
    }),
  )

  fastify.post<{ Params: { name: string }; Body: { folder?: string; from?: string } }>('/api/documents/:name/move', async (req, reply) => inLibraryOrder(async () => {
    try {
      const hasFrom = req.body != null && Object.prototype.hasOwnProperty.call(req.body, 'from')
      const fromFolder = hasFrom ? (req.body?.from ?? '') : undefined
      const from = await resolveLiveDocument(req.params.name, fromFolder)
      const doc = registry.byPath(from)
      if (doc) {
        ignoreUnlink.add(doc.id)
        const w = watchers.get(doc.id)
        if (w) {
          await w.close()
          watchers.delete(doc.id)
        }
      }
      let dest: string
      try {
        dest = await moveLiveDocument(req.params.name, req.body?.folder ?? '', documentDir(), fromFolder)
      } catch (e) {
        if (doc) {
          ignoreUnlink.delete(doc.id)
          await watchDoc(doc)
        }
        throw e
      }
      if (doc) {
        await registry.movePath(doc.id, dest)
        await watchDoc(doc)
        setTimeout(() => ignoreUnlink.delete(doc.id), 1000)
      }
      return { path: dest }
    } catch (e: any) {
      if (e instanceof DocumentFileError) return reply.code(e.status).send({ error: e.message })
      return reply.code(400).send({ error: e.message })
    }
  }))

  fastify.get('/api/documents/archive', async () => listDocumentFolder(archiveDir()))
  fastify.get('/api/documents/trash', async () => listDocumentFolder(trashDir()))

  fastify.put<{ Body: { names?: string[] } }>('/api/documents/order', async (req, reply) => {
    if (!Array.isArray(req.body?.names)) return reply.code(400).send({ error: 'names required' })
    return { names: await saveOrder(req.body.names) }
  })

  fastify.get('/api/identities', async () => loadIdentities())
  fastify.put<{ Body: { type?: string; name?: string } }>('/api/identities', async (req, reply) => {
    const type = req.body?.type
    const name = req.body?.name?.trim()
    if ((type !== 'user' && type !== 'agent') || !name)
      return reply.code(400).send({ error: 'type user|agent and name required' })
    return saveIdentity({ type, name })
  })

  fastify.post<{ Params: { name: string }; Body: { tag?: string } }>('/api/documents/:name/tags', async (req, reply) => inLibraryOrder(async () => {
    try {
      const tags = await addTagToLiveDocument(req.params.name, req.body?.tag ?? '')
      return { tags }
    } catch (e: any) {
      if (e instanceof DocumentFileError) return reply.code(e.status).send({ error: e.message })
      return reply.code(400).send({ error: e.message })
    }
  }))

  fastify.post('/api/documents/trash/empty', async () => ({ deleted: await emptyTrash() }))

  fastify.post<{ Params: { name: string }; Querystring: { folder?: string; path?: string } }>('/api/documents/:name/archive', async (req, reply) =>
    runMove(reply, async () => {
      const from = req.query.path
        ? await resolveLiveDocumentPath(req.params.name, req.query.path)
        : await resolveLiveDocument(req.params.name, req.query.folder)
      const n = basename(from, '.md')
      await moveDocument(from, join(archiveDir(), `${n}.md`))
    }),
  )
  fastify.post<{ Params: { name: string } }>('/api/documents/:name/unarchive', async (req, reply) =>
    runMove(reply, async () => {
      const n = normalizeDocumentName(req.params.name)
      await moveDocument(join(archiveDir(), `${n}.md`), livePath(n))
    }),
  )
  fastify.post<{ Params: { name: string }; Querystring: { folder?: string; path?: string } }>('/api/documents/:name/delete', async (req, reply) =>
    runMove(reply, async () => {
      const from = req.query.path
        ? await resolveLiveDocumentPath(req.params.name, req.query.path)
        : await resolveLiveDocument(req.params.name, req.query.folder)
      const n = basename(from, '.md')
      await moveDocument(from, await freeDocumentPath(trashDir(), n))
    }),
  )
  fastify.post<{ Params: { name: string } }>('/api/documents/:name/restore', async (req, reply) =>
    runMove(reply, async () => {
      const n = normalizeDocumentName(req.params.name)
      await moveDocument(join(trashDir(), `${n}.md`), livePath(n))
    }),
  )

  fastify.post<{ Body: { name?: string } }>('/api/documents', async (req, reply) => inLibraryOrder(async () => {
    try {
      const path = await createDocumentFile(documentDir(), req.body?.name ?? '')
      const doc = await registry.openDoc(path)
      await watchDoc(doc)
      return { id: doc.id }
    } catch (e: any) {
      if (e instanceof DocumentFileError) return reply.code(e.status).send({ error: e.message })
      return reply.code(400).send({ error: e.message })
    }
  }))

  fastify.post<{ Body: { path: string } }>('/api/open', async (req, reply) => inLibraryOrder(async () => {
    try {
      const doc = await registry.openDoc(req.body.path)
      await watchDoc(doc)
      return { id: doc.id }
    } catch (e: any) {
      return reply.code(400).send({ error: e.message })
    }
  }))

  fastify.put<{ Params: { id: string }; Body: { name?: string } }>('/api/docs/:id/file', async (req, reply) => inLibraryOrder(async () => {
    const doc = registry.get(req.params.id)
    if (!doc) return reply.code(404).send({ error: 'unknown doc' })
    try {
      const n = normalizeDocumentName(req.body?.name ?? '')
      const parent = dirname(doc.path)
      const root = resolve(documentDir())
      const parentName = basename(parent)
      const inLibrary =
        resolve(parent) === root ||
        (resolve(dirname(parent)) === root && parentName !== 'archive' && parentName !== 'trash' && !parentName.startsWith('.'))
      if (!inLibrary) return reply.code(400).send({ error: 'can only rename files in the Markdown library' })
      const dest = join(parent, `${n}.md`)
      if (resolve(doc.path) === resolve(dest)) return { id: doc.id, path: doc.path, file: `${n}.md` }
      const oldStem = basename(doc.path, '.md')
      ignoreUnlink.add(doc.id)
      const w = watchers.get(doc.id)
      if (w) {
        await w.close()
        watchers.delete(doc.id)
      }
      try {
        await moveDocument(doc.path, dest)
      } catch (e) {
        ignoreUnlink.delete(doc.id)
        await watchDoc(doc)
        throw e
      }
      await registry.movePath(doc.id, dest)
      await watchDoc(doc)
      setTimeout(() => ignoreUnlink.delete(doc.id), 1000)
      const order = await loadOrder()
      if (order.includes(oldStem)) await saveOrder(order.map(x => (x === oldStem ? n : x)))
      return { id: doc.id, path: doc.path, file: `${n}.md` }
    } catch (e: any) {
      if (e instanceof DocumentFileError) return reply.code(e.status).send({ error: e.message })
      return reply.code(400).send({ error: e.message })
    }
  }))

  fastify.get('/api/recent', async () => registry.recent())

  fastify.get<{ Params: { id: string } }>('/api/docs/:id/history', async (req, reply) => {
    if (!registry.get(req.params.id)) return reply.code(404).send({ error: 'unknown doc' })
    return listSnapshots(req.params.id)
  })

  fastify.get<{ Params: { id: string; file: string } }>('/api/docs/:id/history/:file', async (req, reply) => {
    try {
      return { text: await readSnapshot(req.params.id, req.params.file) }
    } catch (e: any) {
      return reply.code(400).send({ error: e.message })
    }
  })

  fastify.post<{ Params: { id: string }; Body: { file: string } }>('/api/docs/:id/restore', async (req, reply) => inLibraryOrder(async () => {
    const doc = registry.get(req.params.id)
    if (!doc) return reply.code(404).send({ error: 'unknown doc' })
    const text = await readSnapshot(req.params.id, req.body.file)
    const prev = doc.canonicalText
    const msg = await handleClientSave(doc, text)
    if (msg.type === 'patch') {
      broadcast(doc.id, msg)
      events.append(doc.id, { kind: 'human-edit', summary: summarizeDiff(prev, text) })
    }
    return { ok: true }
  }))

  fastify.get<{ Params: { id: string }; Querystring: { since?: string; waitMs?: string } }>(
    '/api/docs/:id/events',
    async (req, reply) => {
      if (!registry.get(req.params.id)) return reply.code(404).send({ error: 'unknown doc' })
      const since = Number(req.query.since ?? 0)
      const waitMs = Math.min(Number(req.query.waitMs ?? 25000), 30000)
      const found = waitMs > 0 ? await events.waitFor(req.params.id, since, waitMs) : events.since(req.params.id, since)
      return { events: found, latest: events.latest(req.params.id) }
    },
  )

  const broadcastComments = async (docId: string) => {
    broadcast(docId, { type: 'comments', comments: await comments.list(docId) })
  }

  const nameFor = async (author: 'you' | 'agent', name?: string) => {
    const type: IdentityType = author === 'agent' ? 'agent' : 'user'
    const fallback = author === 'agent' ? 'agent' : 'user'
    const trimmed = name?.trim()
    if (trimmed && author === 'agent') await saveIdentity({ type: 'agent', name: trimmed })
    if (trimmed) return trimmed
    return currentName(await loadIdentities(), type, fallback)
  }

  fastify.get<{ Params: { id: string } }>('/api/docs/:id/comments', async req => comments.list(req.params.id))

  fastify.post<{
    Params: { id: string }
    Body: { anchorText: string; body: string; author: 'you' | 'agent'; name?: string }
  }>(
    '/api/docs/:id/comments',
    async (req, reply) => {
      if (!registry.get(req.params.id)) return reply.code(404).send({ error: 'unknown doc' })
      const comment = await comments.add(req.params.id, { ...req.body, name: await nameFor(req.body.author, req.body.name) })
      // Events exist to wake a waiting agent, so agent-authored activity is
      // not logged — otherwise the agent would wake itself.
      if (req.body.author !== 'agent') events.append(req.params.id, { kind: 'comment-added', comment })
      await broadcastComments(req.params.id)
      return comment
    },
  )

  fastify.post<{
    Params: { id: string; cid: string }
    Body: { body: string; author: 'you' | 'agent'; name?: string }
  }>(
    '/api/docs/:id/comments/:cid/replies',
    async (req, reply) => {
      try {
        const r = await comments.reply(req.params.id, req.params.cid, {
          ...req.body,
          name: await nameFor(req.body.author, req.body.name),
        })
        if (req.body.author !== 'agent')
          events.append(req.params.id, { kind: 'comment-replied', commentId: req.params.cid, reply: r })
        await broadcastComments(req.params.id)
        return r
      } catch (e: any) {
        return reply.code(404).send({ error: e.message })
      }
    },
  )

  fastify.post<{ Params: { id: string; cid: string }; Body: { author?: 'you' | 'agent' } }>(
    '/api/docs/:id/comments/:cid/resolve',
    async (req, reply) => {
      try {
        await comments.resolve(req.params.id, req.params.cid)
        if (req.body?.author !== 'agent')
          events.append(req.params.id, { kind: 'comment-resolved', commentId: req.params.cid })
        await broadcastComments(req.params.id)
        return { ok: true }
      } catch (e: any) {
        return reply.code(404).send({ error: e.message })
      }
    },
  )

  fastify.delete<{ Params: { id: string; cid: string } }>('/api/docs/:id/comments/:cid', async (req, reply) => {
    if (!registry.get(req.params.id)) return reply.code(404).send({ error: 'unknown doc' })
    try {
      await comments.remove(req.params.id, req.params.cid)
      await broadcastComments(req.params.id)
      return { ok: true }
    } catch (e: any) {
      return reply.code(404).send({ error: e.message })
    }
  })

  fastify.register(async f => {
    f.get<{ Params: { id: string } }>('/ws/:id', { websocket: true }, (socket, req) => {
      const doc = registry.get(req.params.id)
      if (!doc) {
        socket.close(4004, 'unknown doc')
        return
      }
      if (!sockets.has(doc.id)) sockets.set(doc.id, new Set())
      sockets.get(doc.id)!.add(socket)
      send(socket, { type: 'init', docId: doc.id, path: doc.path, text: doc.canonicalText, hash: doc.canonicalHash })
      socket.on('message', async (raw: Buffer) => {
        const msg = JSON.parse(raw.toString()) as ClientMsg
        if (msg.type === 'save') await inLibraryOrder(async () => {
          const prev = doc.canonicalText
          const out = await handleClientSave(doc, msg.text)
          send(socket, { type: 'saved', hash: out.type === 'patch' || out.type === 'saved' ? out.hash : '' })
          if (out.type === 'patch') {
            broadcast(doc.id, out, socket)
            events.append(doc.id, { kind: 'human-edit', summary: summarizeDiff(prev, msg.text) })
          }
        })
      })
      socket.on('close', () => sockets.get(doc.id)?.delete(socket))
    })
  })

  fastify.addHook('onClose', async () => {
    if (themeWatcher) await themeWatcher.close()
  })

  const start = async (port = 4300): Promise<number> => {
    await mkdir(documentDir(), { recursive: true })
    lastGood = await ensureTheme()
    if (!themeWatcher) {
      themeWatcher = chokidar.watch(themePath(), {
        ignoreInitial: true,
        awaitWriteFinish: { stabilityThreshold: 150, pollInterval: 20 },
      })
      themeWatcher.on('change', async () => {
        try {
          lastGood = await loadTheme()
          broadcastAll({ type: 'theme', theme: lastGood })
        } catch {
          // keep lastGood
        }
      })
    }
    let p = port
    for (;;) {
      try {
        await fastify.listen({ port: p, host: '0.0.0.0' })
        break
      } catch (e: any) {
        if (e.code === 'EADDRINUSE' && p !== 0) p++
        else throw e
      }
    }
    const actual = (fastify.server.address() as any).port as number
    mkdirSync(stateDir(), { recursive: true })
    await writeFile(join(stateDir(), 'server.json'), JSON.stringify({ port: actual, pid: process.pid }), 'utf8')
    return actual
  }

  return { fastify, registry, start }
}
