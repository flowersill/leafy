import { useEffect, useRef, useState } from 'react'
import { IconClose, IconFolder, IconRename, IconTrash } from './icons'
import { Modal } from './Modal'
import { requestJson } from './api'
import { isFolderCollapsed, saveFolderCollapsed } from './folderCollapse'

type Folder = { name: string; count: number }
type Action = { type: 'rename' | 'delete'; folder: Folder }

async function loadFolders(): Promise<Folder[]> {
  const [names, documents]: [string[], { folder: string }[]] = await Promise.all([
    requestJson<string[]>('/api/folders', { cache: 'no-store' }, 'Folder request failed.'),
    requestJson<{ folder: string }[]>('/api/documents', { cache: 'no-store' }, 'Folder request failed.'),
  ])
  return names.map(name => ({ name, count: documents.filter(doc => doc.folder === name).length }))
}

export function ManageFolders({ onClose, onChange }: { onClose: () => void; onChange?: () => void }) {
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
        await requestJson(`${path}?count=${folder!.count}`, { method, cache: 'no-store' }, 'Folder request failed.')
        saveFolderCollapsed(folder!.name, false)
      } else {
        const name = (method === 'POST' ? newName : rename).trim().replace(/\/+$/, '')
        await requestJson(path, {
          method,
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name }),
        }, 'Folder request failed.')
        saveFolderCollapsed(name, folder ? isFolderCollapsed(folder.name) : false)
        if (folder && folder.name !== name) saveFolderCollapsed(folder.name, false)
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
    <Modal
      className="manage-folders"
      labelledBy="manage-folders-heading"
      initialFocus={addInput}
      onClose={onClose}
      onEscape={() => {
        if (action?.type === 'delete') cancelAction()
        else onClose()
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
                  <button type="submit" disabled={busy || !rename.trim()}>Save</button>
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
          <button type="submit" disabled={busy || !newName.trim()}>Add</button>
        </form>
      </div>
    </Modal>
  )
}
