import { useEffect, useRef, useState } from 'react'
import { IconClose, IconFolder, IconPlus, IconRename, IconTrash } from './icons'

type Folder = { name: string; count: number }
type Action = { type: 'rename' | 'delete'; folder: Folder }

async function requestJson(url: string, options?: RequestInit) {
  const response = await fetch(url, { cache: 'no-store', ...options })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Folder request failed.')
  return data
}

async function loadFolders(): Promise<Folder[]> {
  const [names, documents]: [string[], { folder: string }[]] = await Promise.all([
    requestJson('/api/folders'),
    requestJson('/api/documents'),
  ])
  return names.map(name => ({ name, count: documents.filter(doc => doc.folder === name).length }))
}

export function ManageFolders({ onClose, onChange }: { onClose: () => void; onChange?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const addInput = useRef<HTMLInputElement>(null)
  const actionInput = useRef<HTMLInputElement>(null)
  const confirmButton = useRef<HTMLButtonElement>(null)
  const [folders, setFolders] = useState<Folder[] | null>(null)
  const [newName, setNewName] = useState('')
  const [action, setAction] = useState<Action | null>(null)
  const [rename, setRename] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    dialog.current?.showModal()
    addInput.current?.focus()
    loadFolders().then(setFolders).catch(error => setError(error.message))
  }, [])

  useEffect(() => {
    if (action?.type === 'rename') actionInput.current?.focus()
    if (action?.type === 'delete') confirmButton.current?.focus()
  }, [action])

  const cancelAction = () => {
    setAction(null)
    setError('')
    addInput.current?.focus()
  }

  const mutate = async (method: 'POST' | 'PATCH' | 'DELETE', folder?: Folder) => {
    if (busy) return
    setBusy(true)
    setError('')
    const path = folder ? `/api/folders/${encodeURIComponent(folder.name)}` : '/api/folders'
    try {
      if (method === 'DELETE') {
        await requestJson(`${path}?count=${folder!.count}`, { method })
      } else {
        await requestJson(path, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: method === 'POST' ? newName : rename }),
        })
      }
      if (method === 'POST') setNewName('')
      setAction(null)
      addInput.current?.focus()
      onChange?.()
      setFolders(await loadFolders())
    } catch (error) {
      setError((error as Error).message)
      if (method === 'DELETE') {
        try {
          const next = await loadFolders()
          setFolders(next)
          const current = next.find(item => item.name === folder!.name)
          setAction(current ? { type: 'delete', folder: current } : null)
        } catch {
          // Keep the original deletion error visible.
        }
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="manage-folders"
      role="dialog"
      aria-labelledby="manage-folders-heading"
      aria-modal="true"
      onCancel={event => {
        event.preventDefault()
        if (action?.type === 'delete') cancelAction()
        else onClose()
      }}
      onClick={event => {
        if (event.target === event.currentTarget) onClose()
      }}
      onKeyDown={event => {
        if (event.key !== 'Tab') return
        const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)')
        const first = controls[0]
        const last = controls[controls.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last?.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first?.focus()
        }
      }}
    >
      <div className="manage-folders-body">
        <header>
          <h2 id="manage-folders-heading">Manage folders</h2>
          <button className="folder-close" type="button" aria-label="Close" onClick={onClose}><IconClose /></button>
        </header>
        {error && <p role="alert" className="inline-error">{error}</p>}
        {folders?.length === 0 && <p>No folders yet.</p>}
        <ul>
          {folders?.map(folder => (
            <li key={folder.name}>
              <div className="folder-actions">
                <span className="folder-name"><IconFolder />{folder.name}</span>
                <button className="folder-rename" type="button" disabled={busy} aria-label={`Rename ${folder.name}`} onClick={() => {
                  setRename(folder.name)
                  setError('')
                  setAction({ type: 'rename', folder })
                }}><IconRename /></button>
                <button className="folder-delete" type="button" disabled={busy} aria-label={`Delete ${folder.name}`} onClick={() => {
                  setError('')
                  setAction({ type: 'delete', folder })
                }}><IconTrash /></button>
              </div>
              {action?.folder.name === folder.name && action.type === 'rename' && (
                <form className="folder-fields" onSubmit={event => {
                  event.preventDefault()
                  if (rename.trim()) void mutate('PATCH', folder)
                }}>
                  <label>
                    Folder name
                    <input ref={actionInput} value={rename} onChange={event => setRename(event.target.value)} />
                  </label>
                  <button disabled={busy || !rename.trim()}>Save</button>
                  <button type="button" disabled={busy} onClick={cancelAction}>Cancel</button>
                </form>
              )}
              {action?.folder.name === folder.name && action.type === 'delete' && (
                <div className="trash-warn">
                  <p>{folder.count
                    ? `Remove this folder? Its ${folder.count} ${folder.count === 1 ? 'document' : 'documents'} will move to the home list. No documents will be deleted.`
                    : 'Remove this empty folder?'}</p>
                  <div className="trash-warn-actions">
                    <button ref={confirmButton} type="button" disabled={busy} onClick={cancelAction}>Cancel</button>
                    <button type="button" disabled={busy} onClick={() => void mutate('DELETE', folder)}>Remove folder</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
        <form className="folder-fields folder-add" onSubmit={event => {
          event.preventDefault()
          if (newName.trim()) void mutate('POST')
        }}>
          <label>
            <input ref={addInput} aria-label="New folder name" placeholder="New folder name" value={newName} onChange={event => setNewName(event.target.value)} />
          </label>
          <button disabled={busy || !newName.trim()}><IconPlus /> Add</button>
        </form>
      </div>
    </dialog>
  )
}
