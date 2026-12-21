import { useEffect, useRef, useState } from 'react'
import type { CommandItem } from './CommandMenu'
import { Chrome } from './Chrome'
import { useLibraryReorder } from './useLibraryReorder'
import { useTheme } from './useTheme'
import { MorphIcon } from 'morphicons/react'
import { IconArchive, IconTrash, chevronRight, chevronDown } from './icons'
import type { DocumentInfo } from '../server/documents'
import type { FolderDocument } from '../server/documentFiles'
import { countTags } from '../shared/tags'
import { DocumentNameField, documentFileName } from './DocumentNameField'
import { ConfirmAction } from './ConfirmAction'
import { createDocumentByName, openAndGo, postDocumentOp } from './documentActions'
import { postJson, requestJson } from './api'
import { createDocumentCommand } from './createDocumentCommand'
import { DocumentContextMenu } from './DocumentContextMenu'
import { isFolderCollapsed, saveFolderCollapsed } from './folderCollapse'

const ONBOARD_KEY = 'leafy.onboarding'

function moveItem<T>(items: T[], from: number, to: number) {
  const next = [...items]
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}

function ReorderHandle({ label }: { label: string }) {
  return (
    <button type="button" className="reorder-handle" draggable={false} aria-label={`Reorder ${label}`} aria-describedby="reorder-help" aria-pressed="false">
      <svg viewBox="0 0 10 16" width="10" height="16" fill="currentColor" aria-hidden="true"><circle cx="2.5" cy="3" r="1.25" /><circle cx="7.5" cy="3" r="1.25" /><circle cx="2.5" cy="8" r="1.25" /><circle cx="7.5" cy="8" r="1.25" /><circle cx="2.5" cy="13" r="1.25" /><circle cx="7.5" cy="13" r="1.25" /></svg>
    </button>
  )
}

export function Landing() {
  const [documents, setDocuments] = useState<DocumentInfo[] | null>(null)
  const [folders, setFolders] = useState<string[]>([])
  const [addingDocumentIn, setAddingDocumentIn] = useState<string | null>(null)
  const [documentDraft, setDocumentDraft] = useState('')
  const [draggingFromFolder, setDraggingFromFolder] = useState(false)
  const documentInput = useRef<HTMLInputElement>(null)
  const [archived, setArchived] = useState<FolderDocument[]>([])
  const [trashed, setTrashed] = useState<FolderDocument[]>([])
  const [showArchive, setShowArchive] = useState(false)
  const [showTrash, setShowTrash] = useState(false)
  const [emptyAsk, setEmptyAsk] = useState(false)
  const [emptying, setEmptying] = useState(false)
  const [closedFolders, setClosedFolders] = useState<string[]>([])
  const [filterTag, setFilterTag] = useState<string | null>(null)
  const [addingFor, setAddingFor] = useState<string | null>(null)
  const [tagDraft, setTagDraft] = useState('')
  const tagInput = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [showOnboarding, setShowOnboarding] = useState(() => localStorage.getItem(ONBOARD_KEY) !== 'off')
  const [error, setError] = useState('')
  const [confirmOp, setConfirmOp] = useState<{ document: DocumentInfo; op: 'archive' | 'delete' } | null>(null)
  const [formError, setFormError] = useState('')
  const { putScheme } = useTheme()
  const setFolderCollapsed = (folder: string, collapsed: boolean) => {
    saveFolderCollapsed(folder, collapsed)
    setClosedFolders(current => collapsed ? [...current, folder] : current.filter(name => name !== folder))
  }
  const reorderStatus = useLibraryReorder((kind, fromId, toId) => {
    if (!documents) return
    const ids = kind === 'folders' ? folders : documents.map(document => document.path)
    const from = ids.indexOf(fromId)
    const to = ids.indexOf(toId)
    if (from < 0 || to < 0 || from === to) return
    let names: string[]
    if (kind === 'folders') {
      names = moveItem(folders, from, to)
      setFolders(names)
    } else {
      const next = moveItem(documents, from, to)
      setDocuments(next)
      names = next.map(document => document.name)
    }
    setError('')
    requestJson(`/api/${kind}/order`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ names }),
    }).catch(error => {
      setError(error.message)
      void reload()
    })
  }, (path, folder) => {
    const document = documents?.find(item => item.path === path)
    if (!document || (document.folder || '') === folder) return
    if (folder) setFolderCollapsed(folder, false)
    void moveTo(document.name, folder, document.folder || '')
  }, setDraggingFromFolder)

  const reload = async () => {
    const json = async (url: string) => {
      const r = await fetch(url, { cache: 'no-store' })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.json()
    }
    try {
      setDocuments(await json('/api/documents'))
    } catch {
      setDocuments([])
    }
    try {
      setArchived(await json('/api/documents/archive'))
    } catch {
      setArchived([])
    }
    try {
      setTrashed(await json('/api/documents/trash'))
    } catch {
      setTrashed([])
    }
    try {
      const names: string[] = await json('/api/folders')
      setFolders(names)
      setClosedFolders(names.filter(isFolderCollapsed))
    } catch {
      setFolders([])
    }
  }

  useEffect(() => {
    reload()
  }, [])

  useEffect(() => {
    if (addingFor) tagInput.current?.focus()
  }, [addingFor])

  useEffect(() => {
    if (addingDocumentIn) documentInput.current?.focus()
  }, [addingDocumentIn])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setAddingFor(null)
      setTagDraft('')
      setAddingDocumentIn(null)
      setDocumentDraft('')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const tagDocument = async (documentName: string, tag: string) => {
    const t = tag.trim()
    if (!t) {
      setAddingFor(null)
      return
    }
    setError('')
    try {
      const n = documentName.replace(/\.md$/i, '')
      await postJson(`/api/documents/${encodeURIComponent(n)}/tags`, { tag: t })
      setAddingFor(null)
      setTagDraft('')
      await reload()
    } catch (e: any) {
      setError(e.message)
    }
  }

  const addDocumentIn = async (folder: string, documentName: string) => {
    const file = documentFileName(documentName)
    if (!file) {
      setAddingDocumentIn(null)
      setDocumentDraft('')
      return
    }
    setError('')
    try {
      await createDocumentByName(`${folder}/${file}`)
    } catch (e: any) {
      setError(e.message)
    }
  }

  const moveTo = async (documentName: string, folder: string, fromFolder: string) => {
    setError('')
    try {
      const n = documentName.replace(/\.md$/i, '')
      await postJson(`/api/documents/${encodeURIComponent(n)}/move`, { folder, from: fromFolder })
      await reload()
    } catch (e: any) {
      setError(e.message)
    }
  }

  const act = async (
    documentName: string,
    op: 'archive' | 'unarchive' | 'delete' | 'restore',
    target?: { folder?: string; path?: string },
  ) => {
    setError('')
    try {
      await postDocumentOp(documentName, op, target)
      await reload()
    } catch (e: any) {
      setError(e.message)
    }
  }

  const empty = async () => {
    if (emptying) return
    setEmptying(true)
    setError('')
    const r = await fetch('/api/documents/trash/empty', { method: 'POST' })
    setEmptying(false)
    if (!r.ok) {
      const body = await r.json().catch(() => ({}))
      setError(body.error || 'Empty trash failed')
      return
    }
    setEmptyAsk(false)
    await reload()
  }

  const items: CommandItem[] = [createDocumentCommand(setError)]

  if (documents === null) return null
  const tagCounts = countTags(documents)
  const activeFilter = filterTag && tagCounts.some(t => t.name === filterTag) ? filterTag : null
  const visible = activeFilter ? documents.filter(s => (s.tags ?? []).includes(activeFilter)) : documents
  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    const file = documentFileName(name)
    if (!file) return
    try {
      await createDocumentByName(file)
    } catch (err: any) {
      setFormError(err.message)
    }
  }
  const stem = name.trim().replace(/\.md$/i, '')
  const rootHasStem = (documents ?? []).some(s => !s.folder && s.name.replace(/\.md$/i, '') === stem)
  const banner =
    formError ||
    (error === 'already exists' && stem && !rootHasStem && !addingDocumentIn ? '' : error)
  const documentItem = (s: DocumentInfo) => {
    return (
      <DocumentContextMenu key={s.path} onArchive={() => setConfirmOp({ document: s, op: 'archive' })} onDelete={() => setConfirmOp({ document: s, op: 'delete' })}>
      <li
        data-reorder-id={s.path}
        data-reorder-label={s.title}
        data-reorder-folder={s.folder || ''}
        draggable={false}
      >
        <ReorderHandle label={s.title} />
        <div className="document-body">
          <button type="button" className="document-title" onClick={e => openAndGo(s.path, e.ctrlKey || e.metaKey)}>
            {s.title}
          </button>
        </div>
        <div className="document-tags">
          {(s.tags ?? []).map((t, i) => (
            <button
              key={t}
              type="button"
              draggable={false}
              className={`document-tag${activeFilter === t ? ' is-selected' : ''}`}
              onClick={() => setFilterTag(v => (v === t ? null : t))}
            >
              {t}{i < (s.tags ?? []).length - 1 || addingFor === s.name ? ',' : ''}
            </button>
          ))}
          {addingFor === s.name ? (
            <input
              ref={tagInput}
              className="tag-input"
              value={tagDraft}
              placeholder="+ Add tag"
              aria-label={`Add tag to ${s.title}`}
              size={Math.max(tagDraft.length, 11)}
              draggable={false}
              onClick={e => e.stopPropagation()}
              onChange={e => setTagDraft(e.target.value.replace(/,/g, ''))}
              onBlur={() => {
                if (tagDraft.trim()) tagDocument(s.name, tagDraft)
                else setAddingFor(null)
              }}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  tagDocument(s.name, tagDraft)
                }
              }}
            />
          ) : (
            <button
              type="button"
              className="tag-add"
              draggable={false}
              aria-label={`Add tag to ${s.title}`}
              onClick={() => {
                setAddingFor(s.name)
                setTagDraft('')
              }}
            >
              #
            </button>
          )}
        </div>
        <button type="button" draggable={false} className="row-action" aria-label="Archive" onClick={() => setConfirmOp({ document: s, op: 'archive' })}>
          <IconArchive />
          <span className="visually-hidden">Archive</span>
        </button>
        <button type="button" draggable={false} className="row-action" aria-label="Delete" onClick={() => setConfirmOp({ document: s, op: 'delete' })}>
          <IconTrash />
          <span className="visually-hidden">Delete</span>
        </button>
      </li>
      </DocumentContextMenu>
    )
  }
  return (
    <>
      <Chrome
        items={items}
        onFoldersChange={reload}
        onToggleAppearance={() => putScheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')}
      />
      {confirmOp && <ConfirmAction
        title={confirmOp.op === 'archive' ? 'Archive document?' : 'Move document to trash?'}
        message={`${confirmOp.document.name} will be moved to ${confirmOp.op === 'archive' ? 'Archive' : 'Trash'}. You can restore it later.`}
        confirmLabel={confirmOp.op === 'archive' ? 'Archive' : 'Move to trash'}
        onCancel={() => setConfirmOp(null)}
        onConfirm={() => {
          const { document, op } = confirmOp
          setConfirmOp(null)
          void act(document.name, op, { folder: document.folder })
        }}
      />}
      <div className="landing">
        <span id="reorder-help" className="visually-hidden">Press Space to pick up, arrow keys to move, Space to drop, or Escape to cancel. Files can also be dragged between folders.</span>
        <div ref={reorderStatus} className="visually-hidden" aria-live="polite" />
        {showOnboarding && (
          <p className="onboarding">
            <span>Edit Markdown in leafy and share the same file with your agent.</span>
            <button
              type="button"
              className="onboarding-dismiss"
              aria-label="Hide"
              onClick={() => {
                localStorage.setItem(ONBOARD_KEY, 'off')
                setShowOnboarding(false)
              }}
            >
              ×
            </button>
          </p>
        )}
        <form className="new-document" onSubmit={create}>
          <button type="submit" className="tag-add" aria-label="Create">+</button>
          <DocumentNameField
            fill
            value={name}
            onChange={v => {
              setName(v)
              setFormError('')
            }}
            ariaLabel="New document name"
          />
        </form>
        {banner && <p className="inline-error">{banner}</p>}
        {tagCounts.length > 0 && (
          <div className="tag-filters">
            <span className="tag-filters-k">Tags:</span>
            {tagCounts.map((t, i) => (
              <button
                key={t.name}
                type="button"
                className={`tag-filter${activeFilter === t.name ? ' is-selected' : ''}`}
                aria-pressed={activeFilter === t.name}
                onClick={() => setFilterTag(v => (v === t.name ? null : t.name))}
              >
                {t.name}{i < tagCounts.length - 1 ? ',' : ''}
              </button>
            ))}
          </div>
        )}
        <div className="folder-list reorder-list">
          <div
            className="root-drop"
            data-folder-drop=""
          >
            {visible.some(s => !s.folder) && (
              <ul className="recent-list folder-documents reorder-list">
                {visible.filter(s => !s.folder).map(documentItem)}
              </ul>
            )}
            {draggingFromFolder && <div className="root-drop-hint">Move to home list</div>}
          </div>
          {folders.map(folder => {
            const rows = visible.filter(s => s.folder === folder)
            const collapsed = closedFolders.includes(folder)
            return (
              <div
                key={folder}
                className="folder-block"
                data-folder-drop={folder}
                data-reorder-id={folders.length > 1 ? folder : undefined}
                data-reorder-label={`folder ${folder}`}
              >
                <div className="dir-row dir-folder">
                  {folders.length > 1 && <ReorderHandle label={`folder ${folder}`} />}
                  <button
                    type="button"
                    className="folder-toggle"
                    aria-expanded={!collapsed}
                    aria-label={collapsed ? `Expand ${folder}` : `Collapse ${folder}`}
                    onClick={() => setFolderCollapsed(folder, !collapsed)}
                  >
                    <span className="folder-toggle-icon"><MorphIcon
                      className="icon"
                      icon={collapsed ? chevronRight : chevronDown}
                      color="currentColor"
                      strokeWidth={1.75}
                    /></span>
                    <span>/{folder}/</span>
                  </button>
                  {addingDocumentIn === folder ? (
                    <form
                      className="document-name-form"
                      onSubmit={e => {
                        e.preventDefault()
                        addDocumentIn(folder, documentDraft)
                      }}
                    >
                      <DocumentNameField
                        ref={documentInput}
                        value={documentDraft}
                        ariaLabel={`Add document to ${folder}`}
                        onChange={v => setDocumentDraft(v.replace(/[\\/]/g, ''))}
                        onBlur={() => addDocumentIn(folder, documentDraft)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            ;(e.target as HTMLInputElement).blur()
                          }
                        }}
                      />
                    </form>
                  ) : (
                    <button
                      type="button"
                      className="tag-add"
                      aria-label={`Add document to ${folder}`}
                      onClick={() => {
                        setFolderCollapsed(folder, false)
                        setAddingDocumentIn(folder)
                        setDocumentDraft('')
                      }}
                    >
                      +
                    </button>
                  )}
                  <span className="dir-rule" aria-hidden="true">{'- - - - '.repeat(24).trimEnd()}</span>
                </div>
                {!collapsed && rows.length > 0 && <ul className="recent-list folder-documents reorder-list">{rows.map(documentItem)}</ul>}
              </div>
            )
          })}
        </div>
        {archived.length > 0 && (
          <section className="landing-archive">
            <button
              type="button"
              className="landing-fold"
              aria-expanded={showArchive}
              onClick={() => setShowArchive(v => !v)}
            >
              {showArchive ? 'Hide archive' : 'Archive'}
            </button>
            {showArchive && (
              <ul className="archive-list">
                {archived.map(s => (
                  <li key={s.path}>
                    <span>{s.title}</span>
                    <button type="button" className="row-action-text" onClick={() => act(s.name, 'unarchive')}>
                      Unarchive
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {trashed.length > 0 && (
          <section className="landing-trash">
            <button
              type="button"
              className="landing-fold"
              aria-expanded={showTrash}
              onClick={() => {
                setShowTrash(v => !v)
                setEmptyAsk(false)
              }}
            >
              {showTrash ? 'Hide trash' : 'Trash'}
            </button>
            {showTrash && (
              <>
                <ul className="trash-list">
                  {trashed.map(s => (
                    <li key={s.path}>
                      <span>{s.title}</span>
                      <button type="button" className="row-action-text" onClick={() => act(s.name, 'restore')}>
                        Restore
                      </button>
                    </li>
                  ))}
                </ul>
                {emptyAsk ? (
                  <div className="trash-warn" role="alert">
                    <p>Delete {trashed.length} {trashed.length === 1 ? 'document' : 'documents'} in trash forever?</p>
                    <div className="trash-warn-actions">
                      <button type="button" className="trash-warn-cancel" onClick={() => setEmptyAsk(false)}>Cancel</button>
                      <button type="button" className="trash-warn-confirm" disabled={emptying} onClick={empty}>Delete forever</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" className="empty-trash" onClick={() => setEmptyAsk(true)}>
                    Empty trash
                  </button>
                )}
              </>
            )}
          </section>
        )}
      </div>
    </>
  )
}
