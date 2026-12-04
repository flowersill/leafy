import { spawn, execFile } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { realpathSync } from 'node:fs'
import { resolve, join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readServerLock, isServerAlive } from './server/serverLock'
import { installApp } from './server/installApp'
import { pollEvents, formatEvents, formatComments } from './server/eventsClient'
import { publicUrls } from './server/urls'
import { documentDir } from './server/paths'
import { prepareOpenArg, normalizeDocumentName, resolveDocumentArg } from './server/documentPath'
import { formatIdentities, loadIdentities, saveIdentity } from './server/identities'

const here = dirname(fileURLToPath(import.meta.url))

async function ensureServer(): Promise<number> {
  const lock = await readServerLock()
  if (lock && (await isServerAlive(lock))) return lock.port
  const child = spawn(process.execPath, [join(here, 'server-entry.js')], { detached: true, stdio: 'ignore' })
  child.unref()
  for (let i = 0; i < 50; i++) {
    await new Promise(r => setTimeout(r, 100))
    const l = await readServerLock()
    if (l && (await isServerAlive(l))) return l.port
  }
  throw new Error('leafy server failed to start')
}

const openBrowser = (url: string) => {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open'
  execFile(cmd, [url], () => {})
}

// Ensure the server is up and the doc is open+watched; returns its id.
async function openViaApi(file: string): Promise<{ port: number; id: string }> {
  const port = await ensureServer()
  const r = await fetch(`http://127.0.0.1:${port}/api/open`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: resolve(file) }),
  })
  const body = (await r.json()) as { id?: string; error?: string }
  if (!r.ok) throw new Error(body.error)
  return { port, id: body.id! }
}

const post = async (port: number, path: string, body: unknown) => {
  const r = await fetch(`http://127.0.0.1:${port}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!r.ok) throw new Error(((await r.json()) as any).error)
  return r.json()
}

const get = async (port: number, path: string) => {
  const r = await fetch(`http://127.0.0.1:${port}${path}`)
  if (!r.ok) throw new Error(((await r.json()) as any).error)
  return r.json()
}

const formatDocumentList = (rows: { name: string; title: string; active?: boolean; folder?: string; path?: string }[]) => {
  const stemCounts = new Map<string, number>()
  for (const s of rows) {
    const stem = s.name.replace(/\.md$/i, '')
    stemCounts.set(stem, (stemCounts.get(stem) ?? 0) + 1)
  }
  return rows
    .map(s => {
      const stem = s.name.replace(/\.md$/i, '')
      // Nested always absolute; root bare only when its stem is unique among live rows.
      const needsAbs = Boolean(s.folder) || (stemCounts.get(stem) ?? 0) > 1
      const selector = needsAbs && s.path ? s.path : stem
      return s.active ? `${selector}\t${s.title}\topen` : `${selector}\t${s.title}`
    })
    .join('\n')
}

const flag = (args: string[], name: string): string | undefined =>
  args.includes(name) ? args[args.indexOf(name) + 1] : undefined

const takeFlag = (args: string[], name: string): { value: string | undefined; rest: string[] } => {
  const i = args.indexOf(name)
  if (i < 0) return { value: undefined, rest: args }
  return { value: args[i + 1], rest: [...args.slice(0, i), ...args.slice(i + 2)] }
}

export async function runCli(args: string[]) {
  if (args[0] === 'wait') {
    let file = args[1]
    if (!file) throw new Error('usage: leafy wait <file.md> [--timeout <sec>] [--since <seq>]')
    file = await prepareOpenArg(file)
    const { port, id } = await openViaApi(file)
    const timeoutSec = Number(flag(args, '--timeout') ?? 3600)
    const sinceArg = flag(args, '--since')
    const since =
      sinceArg !== undefined
        ? Number(sinceArg)
        : ((await (await fetch(`http://127.0.0.1:${port}/api/docs/${id}/events?since=0&waitMs=0`)).json()) as any).latest
    const { events } = await pollEvents(port, id, since, timeoutSec * 1000)
    if (!events.length) {
      console.log(`no changes within ${timeoutSec}s`)
      throw Object.assign(new Error(`no changes within ${timeoutSec}s`), { exitCode: 2 })
    }
    console.log(formatEvents(events, file))
    return
  }
  if (args[0] === 'comments') {
    let file = args[1]
    if (!file) throw new Error('usage: leafy comments <file.md>')
    file = await prepareOpenArg(file)
    const { port, id } = await openViaApi(file)
    const list = await (await fetch(`http://127.0.0.1:${port}/api/docs/${id}/comments`)).json()
    console.log(formatComments(list))
    return
  }
  if (args[0] === 'comment') {
    let file = args[1]
    let rest = args.slice(2)
    const on = takeFlag(rest, '--on')
    rest = on.rest
    const named = takeFlag(rest, '--name')
    rest = named.rest
    if (!file || !rest.length)
      throw new Error('usage: leafy comment <file.md> [--on "<exact doc text>"] [--name <agent>] <text...>')
    file = await prepareOpenArg(file)
    const { port, id } = await openViaApi(file)
    const c = (await post(port, `/api/docs/${id}/comments`, {
      anchorText: on.value ?? '',
      body: rest.join(' '),
      author: 'agent',
      name: named.value,
    })) as { id: string }
    console.log(`commented ${c.id}${on.value ? ` on "${on.value}"` : ' (general)'}`)
    return
  }
  if (args[0] === 'reply') {
    let [, file, commentId, ...words] = args
    const named = takeFlag(words, '--name')
    words = named.rest
    if (!file || !commentId || !words.length)
      throw new Error('usage: leafy reply <file.md> <commentId> [--name <agent>] <text...>')
    file = await prepareOpenArg(file)
    const { port, id } = await openViaApi(file)
    await post(port, `/api/docs/${id}/comments/${commentId}/replies`, {
      body: words.join(' '),
      author: 'agent',
      name: named.value,
    })
    console.log(`replied to ${commentId}`)
    return
  }
  if (args[0] === 'resolve') {
    let [, file, commentId] = args
    if (!file || !commentId) throw new Error('usage: leafy resolve <file.md> <commentId>')
    file = await prepareOpenArg(file)
    const { port, id } = await openViaApi(file)
    await post(port, `/api/docs/${id}/comments/${commentId}/resolve`, { author: 'agent' })
    console.log(`resolved ${commentId}`)
    return
  }
  if (args[0] === 'list') {
    const bucket = args[1] ?? ''
    const api =
      bucket === '' ? '/api/documents' : bucket === 'archive' ? '/api/documents/archive' : bucket === 'trash' ? '/api/documents/trash' : null
    if (!api) throw Object.assign(new Error('usage: leafy list [archive|trash]'), { exitCode: 1 })
    const port = await ensureServer()
    const text = formatDocumentList(await get(port, api))
    if (text) console.log(text)
    return
  }
  if (args[0] === 'path') {
    const name = args[1]
    if (!name) throw Object.assign(new Error('usage: leafy path <name-or-path>'), { exitCode: 1 })
    console.log(await resolveDocumentArg(name))
    return
  }
  if (args[0] === 'identity') {
    const type = args[1]
    const name = args.slice(2).join(' ').trim()
    if (!type) {
      const text = formatIdentities(await loadIdentities())
      if (text) console.log(text)
      return
    }
    if ((type !== 'user' && type !== 'agent') || !name)
      throw Object.assign(new Error('usage: leafy identity [user|agent] <name>'), { exitCode: 1 })
    await saveIdentity({ type, name })
    console.log(`${type}\t${name}`)
    return
  }
  if (args[0] === '--serve') {
    if (args.includes('--port')) process.env.LEAFY_PORT = args[args.indexOf('--port') + 1]
    const { buildServer } = await import('./server/app')
    const srv = await buildServer()
    const actual = await srv.start(Number(process.env.LEAFY_PORT || 4300))
    publicUrls(actual, '/').forEach(u => console.log(u))
    return
  }
  if (args[0] === 'install-app') {
    await installApp()
    return
  }
  const fileOps = { archive: 'archived', unarchive: 'unarchived', delete: 'deleted', restore: 'restored' } as const
  if (args[0] && args[0] in fileOps) {
    const op = args[0] as keyof typeof fileOps
    const name = args[1]
    if (!name) throw new Error(`usage: leafy ${op} <name>`)
    const n = normalizeDocumentName(name)
    const port = await ensureServer()
    await post(port, `/api/documents/${encodeURIComponent(n)}/${op}`, {})
    console.log(`${fileOps[op]} ${n}`)
    return
  }
  if (args[0] === 'empty-trash') {
    const port = await ensureServer()
    const { deleted } = (await post(port, '/api/documents/trash/empty', {})) as { deleted: number }
    console.log(`emptied trash (${deleted})`)
    return
  }
  if (!args[0]) {
    const port = await ensureServer()
    await mkdir(documentDir(), { recursive: true })
    const urls = publicUrls(port, '/')
    urls.forEach(u => console.log(u))
    openBrowser(urls[0])
    return
  }
  if (args[0].startsWith('-')) {
    console.log(
      'usage: leafy | leafy <file.md> | leafy wait <file.md> [--timeout <sec>] [--since <seq>] |\n' +
        '       leafy list [archive|trash] | leafy path <name-or-path> | leafy identity [user|agent] <name> |\n' +
        '       leafy comments <file.md> | leafy comment <file.md> [--on "<text>"] [--name <agent>] <text...> |\n' +
        '       leafy reply <file.md> <id> [--name <agent>] <text...> | leafy resolve <file.md> <id> |\n' +
        '       leafy archive|unarchive|delete|restore <name> | leafy empty-trash |\n' +
        '       leafy --serve [--port N] | leafy install-app',
    )
    throw Object.assign(new Error('usage'), { exitCode: 1 })
  }
  const file = await prepareOpenArg(args[0])
  const { port, id } = await openViaApi(file)
  const urls = publicUrls(port, `/doc/${id}`)
  urls.forEach(u => console.log(u))
  openBrowser(urls[0])
}

const invokedAsCli = () => {
  const argv1 = process.argv[1]
  if (!argv1) return false
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(argv1)
  } catch {
    return false
  }
}

if (invokedAsCli()) {
  runCli(process.argv.slice(2)).catch(e => {
    console.error(e.message)
    process.exit(e.exitCode ?? 1)
  })
}
