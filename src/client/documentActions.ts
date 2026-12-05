export const openAndGo = async (path: string, newTab = false) => {
  // Open synchronously so browsers don't block the tab while the API request runs.
  const tab = newTab ? window.open('about:blank', '_blank') : null
  if (newTab && !tab) {
    alert('leafy: could not open a new tab')
    return
  }
  if (tab) tab.opener = null
  try {
    const r = await fetch('/api/open', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path }),
    })
    const body = await r.json()
    if (!r.ok) throw new Error(body.error || r.statusText)
    if (tab) tab.location.href = `/doc/${body.id}`
    else location.href = `/doc/${body.id}`
  } catch (error) {
    tab?.close()
    alert(`leafy: ${error instanceof Error ? error.message : 'could not open document'}`)
  }
}

export const createDocumentByName = async (name: string) => {
  const r = await fetch('/api/documents', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  })
  const body = await r.json()
  if (r.ok) location.href = `/doc/${body.id}`
  else throw new Error(body.error)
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
  const r = await fetch(`/api/documents/${encodeURIComponent(n)}/${op}${qs ? `?${qs}` : ''}`, { method: 'POST', cache: 'no-store' })
  const body = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(body.error || r.statusText)
}
