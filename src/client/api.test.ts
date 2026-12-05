import { afterEach, expect, it, vi } from 'vitest'
import { postJson, requestJson } from './api'

afterEach(() => vi.unstubAllGlobals())

it('posts JSON and returns the parsed response', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'abc' }), { status: 200 }))
  vi.stubGlobal('fetch', fetch)
  await expect(postJson('/api/open', { path: '/note.md' })).resolves.toEqual({ id: 'abc' })
  expect(fetch).toHaveBeenCalledWith('/api/open', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ path: '/note.md' }),
  })
})

it('surfaces server errors and falls back for non-JSON failures', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'already exists' }), { status: 409 }))
    .mockResolvedValueOnce(new Response('', { status: 500 }))
  vi.stubGlobal('fetch', fetch)
  await expect(requestJson('/first')).rejects.toThrow('already exists')
  await expect(requestJson('/second', undefined, 'Request failed')).rejects.toThrow('Request failed')
})

it('propagates network failures', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
  await expect(requestJson('/api/documents')).rejects.toThrow('offline')
})

it('does not treat invalid successful JSON as a valid response', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('not json', { status: 200 })))
  await expect(requestJson('/api/open')).rejects.toThrow()
})
