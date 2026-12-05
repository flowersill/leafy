import { postJson, requestJson } from './api'

export const openAndGo = async (path: string, newTab = false) => {
  // Open synchronously so browsers don't block the tab while the API request runs.
  const tab = newTab ? window.open('about:blank', '_blank') : null
  if (newTab && !tab) {
    alert('leafy: could not open a new tab')
    return
  }
  if (tab) tab.opener = null
  try {
    const body = await postJson<{ id: string }>('/api/open', { path })
    if (tab) tab.location.href = `/doc/${body.id}`
    else location.href = `/doc/${body.id}`
  } catch (error) {
    tab?.close()
    alert(`leafy: ${error instanceof Error ? error.message : 'could not open document'}`)
  }
}

export const createDocumentByName = async (name: string) => {
  const body = await postJson<{ id: string }>('/api/documents', { name })
  location.href = `/doc/${body.id}`
}

export const postDocumentOp = async (
  name: string,
  op: 'archive' | 'unarchive' | 'delete' | 'restore',
  target?: { folder?: string; path?: string },
) => {
  const n = name.replace(/\.md$/i, '')
  const query = new URLSearchParams()
  if (target?.folder !== undefined) query.set('folder', target.folder)
  if (target?.path) query.set('path', target.path)
  const qs = query.toString()
  await requestJson(`/api/documents/${encodeURIComponent(n)}/${op}${qs ? `?${qs}` : ''}`, { method: 'POST', cache: 'no-store' })
}
