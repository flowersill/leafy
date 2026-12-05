import { useCallback, useEffect, useRef, useState } from 'react'
import { EditorView, type EditorHandle } from './EditorView'
import { StatusPill } from './StatusPill'
import { FrontmatterCard } from './FrontmatterCard'
import { FilenameInput } from './FilenameInput'
import { Sidebar } from './Sidebar'
import { HistoryPanel } from './HistoryPanel'
import { CommentsRail } from './CommentsRail'
import { CommandMenu, type CommandItem } from './CommandMenu'
import { IconButton } from './IconButton'
import { ManageFolders } from './ManageFolders'
import { Settings } from './Settings'
import { useFileReorder } from './useFileReorder'
import { useTheme } from './useTheme'
import { MorphIcon, type IconInput } from 'morphicons/react'
import {
  IconArchive,
  IconComment,
  IconFolder,
  IconFrontmatter,
  IconHistory,
  IconHome,
  IconList,
  IconSettings,
  IconVisibility,
  IconPlus,
  IconTrash,
  closeIcon,
  lockIcon,
  menuIcon,
  moonIcon,
  sunIcon,
  unlockIcon,
} from './icons'
import type { SyncStatus } from './useSync'
import type { Comment } from '../server/comments'
import type { DocumentInfo } from '../server/documents'
import type { FolderDocument } from '../server/documentFiles'
import { countTags } from '../shared/tags'
import { DocumentNameField, documentFileName } from './DocumentNameField'
import { ConfirmAction } from './ConfirmAction'

const chevronRight = 'M9 6l6 6-6 6'
const chevronDown = 'M6 9l6 6 6-6'

const OUTLINE_KEY = 'leafy.outline'
const ONBOARD_KEY = 'leafy.onboarding'
const COMMENTS_KEY = 'leafy.comments'
const EDIT_KEY = 'leafy.edit'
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

const documentNameFromPath = (path: string) => {
  const base = path.replace(/\\/g, '/').split('/').pop() ?? ''
  return base.replace(/\.md$/i, '')
}

const createDocumentByName = async (name: string) => {
  const r = await fetch('/api/documents', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  })
  const body = await r.json()
  if (r.ok) location.href = `/doc/${body.id}`
  else throw new Error(body.error)
}

const postDocumentOp = async (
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

function useMenuOpen() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(v => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return [open, setOpen] as const
}

function useResolvedDark() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  useEffect(() => {
    const el = document.documentElement
    const sync = () => setDark(el.dataset.theme === 'dark')
    sync()
    const obs = new MutationObserver(sync)
    obs.observe(el, { attributes: true, attributeFilter: ['data-theme'] })
    return () => obs.disconnect()
  }, [])
  return dark
}

function ToggleIcon({ icon, strokeWidth = 1.75 }: { icon: IconInput; strokeWidth?: number }) {
  return <MorphIcon className="icon" icon={icon} color="currentColor" strokeWidth={strokeWidth} />
}

function Chrome({
  items,
  onToggleAppearance,
  onFoldersChange,
}: {
  items: CommandItem[]
  onToggleAppearance: () => void
  onFoldersChange?: () => void
}) {
  const [open, setOpen] = useMenuOpen()
  const [managingFolders, setManagingFolders] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const header = useRef<HTMLElement>(null)
  const dark = useResolvedDark()
  const folderItem: CommandItem = {
    id: 'folders',
    group: 'nav',
    label: 'Manage folders',
    icon: <IconFolder />,
    run: () => setManagingFolders(true),
  }
  const settingsItem: CommandItem = {
    id: 'settings',
    group: 'nav',
    label: 'Settings',
    icon: <IconSettings />,
    run: () => setShowSettings(true),
  }
  const lastNav = items.reduce((end, item, index) => (item.group === 'nav' ? index + 1 : end), 0)
  const menuItems = [...items.slice(0, lastNav), folderItem, settingsItem, ...items.slice(lastNav)]
  return (
    <>
      <div className="chrome-bar chrome-bar-top" aria-hidden="true" />
      <div className="chrome-bar chrome-bar-bottom" aria-hidden="true" />
      <header className="doc-header" ref={header}>
        <IconButton label="Menu" className={`menu-toggle${open ? ' is-active' : ''}`} expanded={open} onClick={() => setOpen(v => !v)}>
          <ToggleIcon icon={open ? closeIcon : menuIcon} />
        </IconButton>
        <CommandMenu open={open && !managingFolders && !showSettings} onClose={() => setOpen(false)} items={menuItems} />
      </header>
      {managingFolders && <ManageFolders onChange={onFoldersChange} onClose={() => {
        setManagingFolders(false)
        setOpen(false)
        requestAnimationFrame(() => header.current?.querySelector<HTMLButtonElement>('.menu-toggle')?.focus())
      }} />}
      {showSettings && <Settings onClose={() => {
        setShowSettings(false)
        setOpen(false)
        requestAnimationFrame(() => header.current?.querySelector<HTMLButtonElement>('.menu-toggle')?.focus())
      }} />}
      <IconButton label="Switch appearance" className="theme-toggle" onClick={onToggleAppearance}>
        <ToggleIcon icon={dark ? moonIcon : sunIcon} strokeWidth={2} />
      </IconButton>
    </>
  )
}

export function App({ docId }: { docId: string }) {
  const [status, setStatus] = useState<SyncStatus>('connecting')
  const [frontmatter, setFrontmatter] = useState<string | null>(null)
  const [handle, setHandle] = useState<EditorHandle | null>(null)
  const [showHistory, setShowHistory] = useState(false)
  const [showFrontmatter, setShowFrontmatter] = useState(false)
  const [comments, setComments] = useState<Comment[]>([])
  const [pendingAnchor, setPendingAnchor] = useState<string | null>(null)
  const [focusCommentId, setFocusCommentId] = useState<string | null>(null)
  const [docPath, setDocPath] = useState('')
  const [fileError, setFileError] = useState('')
  const [confirmOp, setConfirmOp] = useState<'archive' | 'delete' | null>(null)
  const [showOutline, setShowOutline] = useState(() => localStorage.getItem(OUTLINE_KEY) === 'on')
  const [showComments, setShowComments] = useState(() => localStorage.getItem(COMMENTS_KEY) !== 'off')
  const [editable, setEditable] = useState(() => localStorage.getItem(EDIT_KEY) !== 'off')
  const { apply, putScheme } = useTheme()

  const onFrontmatter = useCallback((fm: string | null) => setFrontmatter(fm), [])
  const onComments = useCallback((c: unknown[]) => setComments(c as Comment[]), [])

  useEffect(() => {
    document.title = docPath ? `${docPath.replace(/\\/g, '/').split('/').pop()} · leafy` : 'leafy'
    return () => { document.title = 'leafy' }
  }, [docPath])

  useEffect(() => {
    fetch(`/api/docs/${docId}/comments`)
      .then(r => r.json())
      .then(c => Array.isArray(c) && setComments(c))
      .catch(() => {})
  }, [docId])

  const toggleOutline = () => {
    setShowOutline(v => {
      const next = !v
      localStorage.setItem(OUTLINE_KEY, next ? 'on' : 'off')
      return next
    })
  }

  const toggleComments = () => {
    const next = !showComments
    setShowComments(next)
    localStorage.setItem(COMMENTS_KEY, next ? 'on' : 'off')
  }

  useEffect(() => {
    if (!pendingAnchor) return
    setShowComments(true)
    localStorage.setItem(COMMENTS_KEY, 'on')
  }, [pendingAnchor])

  const onFocusComment = useCallback((id: string) => {
    setFocusCommentId(id)
    setShowComments(true)
    localStorage.setItem(COMMENTS_KEY, 'on')
  }, [])

  const toggleHistory = () => setShowHistory(v => !v)
  const toggleFrontmatter = () => setShowFrontmatter(v => !v)

  const toggleEdit = () => {
    const next = !editable
    setEditable(next)
    localStorage.setItem(EDIT_KEY, next ? 'on' : 'off')
  }

  useEffect(() => {
    handle?.editor.setEditable(editable)
  }, [handle, editable])

  const goFileOp = async (op: 'archive' | 'delete') => {
    setFileError('')
    try {
      await postDocumentOp(documentNameFromPath(docPath), op, { path: docPath })
      location.href = '/'
    } catch (e: any) {
      setFileError(e.message)
    }
  }

  const items: CommandItem[] = [
    { id: 'home', group: 'nav', label: 'Home', icon: <IconHome />, run: () => { location.href = '/' } },
    {
      id: 'new',
      group: 'nav',
      label: 'Create new doc',
      icon: <IconPlus />,
      prompt: 'create-new-doc.md',
      run: name => {
        if (name) createDocumentByName(name).catch(e => setFileError(e.message))
      },
    },
    { id: 'History', group: 'view', label: 'History', icon: <IconHistory />, trailing: <IconVisibility open={showHistory} />, active: showHistory, stayOpen: true, run: toggleHistory },
    { id: 'outline', group: 'view', label: 'Outline', icon: <IconList />, trailing: <IconVisibility open={showOutline} />, active: showOutline, stayOpen: true, run: toggleOutline },
    { id: 'Frontmatter', group: 'view', label: 'Frontmatter', icon: <IconFrontmatter />, trailing: <IconVisibility open={showFrontmatter} />, active: showFrontmatter, stayOpen: true, run: toggleFrontmatter },
    { id: 'Archive', group: 'actions', label: 'Archive', icon: <IconArchive />, run: () => setConfirmOp('archive') },
    { id: 'Delete', group: 'actions', label: 'Delete', icon: <IconTrash />, run: () => setConfirmOp('delete') },
  ]

  const hasComments = comments.length > 0 || pendingAnchor !== null
  const railVisible = showComments && hasComments

  return (
    <>
      <Chrome
        items={items}
        onToggleAppearance={() => putScheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')}
      />
      {confirmOp && <ConfirmAction
        title={confirmOp === 'archive' ? 'Archive document?' : 'Move document to trash?'}
        message={`${documentNameFromPath(docPath)}.md will be moved to ${confirmOp === 'archive' ? 'Archive' : 'Trash'}. You can restore it later.`}
        confirmLabel={confirmOp === 'archive' ? 'Archive' : 'Move to trash'}
        onCancel={() => setConfirmOp(null)}
        onConfirm={() => { const op = confirmOp; setConfirmOp(null); void goFileOp(op) }}
      />}
      <div className="doc-tools-left">
        <IconButton
          label={editable ? 'View only' : 'Edit'}
          className={`edit-toggle${editable ? '' : ' is-locked'}`}
          pressed={!editable}
          onClick={toggleEdit}
        >
          <ToggleIcon icon={editable ? unlockIcon : lockIcon} />
        </IconButton>
        <StatusPill status={status} />
      </div>
      {hasComments && (
        <IconButton
          label={railVisible ? 'Hide comments' : 'Show comments'}
          className={`comments-toggle${railVisible ? ' is-active' : ''}`}
          expanded={railVisible}
          onClick={toggleComments}
        >
          <IconComment />
        </IconButton>
      )}
      <div className="app">
        <main className="doc-column">
        {fileError && <p className="inline-error">{fileError}</p>}
        {status === 'file-missing' && (
          <div className="banner">The file was deleted or renamed on disk. Your buffer is still here. Copy anything you need.</div>
        )}
        {docPath && (
          <nav className="file-nav" aria-label="File path">
            {docPath.replace(/\\/g, '/')}
          </nav>
        )}
        <FilenameInput
          docId={docId}
          path={docPath}
          readOnly={!editable}
          onRenamed={setDocPath}
        />
        {showHistory && <HistoryPanel docId={docId} />}
        {showOutline && <Sidebar editor={handle?.editor ?? null} />}
        {showFrontmatter && (
          <FrontmatterCard
            frontmatter={frontmatter}
            readOnly={!editable}
            onChange={fm => {
              setFrontmatter(fm)
              handle?.setFrontmatter(fm)
            }}
          />
        )}
        <EditorView
          docId={docId}
          editable={editable}
          comments={comments}
          pendingAnchor={pendingAnchor}
          onReady={setHandle}
          onStatus={setStatus}
          onFrontmatter={onFrontmatter}
          onComments={onComments}
          onCommentAnchor={setPendingAnchor}
          onFocusComment={onFocusComment}
          onTheme={apply}
          onPath={setDocPath}
        />
      </main>
      </div>
      {railVisible && (
        <CommentsRail
          docId={docId}
          comments={comments}
          editor={handle?.editor ?? null}
          pendingAnchor={pendingAnchor}
          focusCommentId={focusCommentId}
          onClearPendingAnchor={() => setPendingAnchor(null)}
        />
      )}
    </>
  )
}

export function Landing() {
  const [documents, setDocuments] = useState<DocumentInfo[] | null>(null)
  const [folders, setFolders] = useState<string[]>([])
  const [addingDocumentIn, setAddingDocumentIn] = useState<string | null>(null)
  const [documentDraft, setDocumentDraft] = useState('')
  const [dropOn, setDropOn] = useState<string | null>(null)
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
  const dragFrom = useRef<string | null>(null)
  const reorderStatus = useFileReorder((fromPath, toPath) => {
    if (!documents) return
    const from = documents.findIndex(document => document.path === fromPath)
    const to = documents.findIndex(document => document.path === toPath)
    if (from < 0 || to < 0 || from === to) return
    const next = [...documents]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    setDocuments(next)
    fetch('/api/documents/order', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ names: next.map(document => document.name) }),
    }).then(response => { if (!response.ok) void reload() }).catch(() => reload())
  }, (path, folder) => {
    const document = documents?.find(item => item.path === path)
    if (!document || (document.folder || '') === folder) return
    if (folder) setClosedFolders(current => current.filter(item => item !== folder))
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
      setFolders(await json('/api/folders'))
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
      const r = await fetch(`/api/documents/${encodeURIComponent(n)}/tags`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tag: t }),
      })
      const body = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(body.error || r.statusText)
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
      const r = await fetch(`/api/documents/${encodeURIComponent(n)}/move`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ folder, from: fromFolder }),
      })
      const body = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(body.error || r.statusText)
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

  const items: CommandItem[] = [
    {
      id: 'new',
      group: 'nav',
      label: 'Create new doc',
      icon: <IconPlus />,
      prompt: 'create-new-doc.md',
      run: n => {
        if (n) createDocumentByName(n).catch(e => setError(e.message))
      },
    },
  ]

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
  const allowFolderDrop = (e: React.DragEvent) => {
    if (!dragFrom.current) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }
  const enterFolder = (folder: string) => (e: React.DragEvent) => {
    if (!dragFrom.current) return
    e.preventDefault()
    setDropOn(folder || '/')
  }
  const leaveFolder = (folder: string) => (e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return
    const key = folder || '/'
    setDropOn(v => (v === key ? null : v))
  }
  const dropOnFolder = (folder: string) => (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDropOn(null)
    setDraggingFromFolder(false)
    const fromPath = dragFrom.current
    dragFrom.current = null
    if (!fromPath) return
    const document = documents.find(s => s.path === fromPath)
    if (!document || (document.folder || '') === folder) return
    if (folder) setClosedFolders(v => v.filter(f => f !== folder))
    moveTo(document.name, folder, document.folder || '')
  }
  const documentItem = (s: DocumentInfo) => {
    return (
      <li
        key={s.path}
        data-reorder-id={s.path}
        data-reorder-label={s.title}
        data-reorder-folder={s.folder || ''}
        draggable={false}
        onDragStart={event => {
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('text/plain', s.name)
          dragFrom.current = s.path
          setDraggingFromFolder(Boolean(s.folder))
        }}
        onDragEnd={() => {
          dragFrom.current = null
          setDropOn(null)
          setDraggingFromFolder(false)
        }}
        onDragOver={e => e.preventDefault()}
        onDrop={event => {
          const source = documents.find(document => document.path === dragFrom.current)
          if (source && source.folder !== s.folder) {
            dropOnFolder(s.folder)(event)
            return
          }
          event.stopPropagation()
          const fromPath = dragFrom.current
          dragFrom.current = null
          if (!fromPath || fromPath === s.path) return
          const from = documents.findIndex(x => x.path === fromPath)
          const to = documents.findIndex(x => x.path === s.path)
          if (from < 0 || to < 0) return
          const next = [...documents]
          const [moved] = next.splice(from, 1)
          next.splice(to, 0, moved)
          setDocuments(next)
          fetch('/api/documents/order', {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ names: next.map(x => x.name) }),
          }).catch(() => reload())
        }}
      >
        <button type="button" className="reorder-handle" draggable={false} aria-label={`Reorder ${s.title}`} aria-describedby="reorder-help" aria-pressed="false">
          <svg viewBox="0 0 10 16" width="10" height="16" fill="currentColor" aria-hidden="true"><circle cx="2.5" cy="3" r="1.25" /><circle cx="7.5" cy="3" r="1.25" /><circle cx="2.5" cy="8" r="1.25" /><circle cx="7.5" cy="8" r="1.25" /><circle cx="2.5" cy="13" r="1.25" /><circle cx="7.5" cy="13" r="1.25" /></svg>
        </button>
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
              +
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
        <span id="reorder-help" className="visually-hidden">Press Space to pick up, arrow keys to move, Space to drop, or Escape to cancel. Drag the file row to move it between folders.</span>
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
          <DocumentNameField
            fill
            value={name}
            onChange={v => {
              setName(v)
              setFormError('')
            }}
            ariaLabel="New document name"
          />
          <button type="submit" className="tag-add" aria-label="Create">+</button>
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
        <div className="folder-list">
          <div
            className={`root-drop${dropOn === '/' ? ' is-drop' : ''}`}
            data-folder-drop=""
            onDragEnter={enterFolder('')}
            onDragOver={allowFolderDrop}
            onDragLeave={leaveFolder('')}
            onDrop={dropOnFolder('')}
          >
            {visible.some(s => !s.folder) && (
              <ul className="recent-list folder-documents">
                {visible.filter(s => !s.folder).map(documentItem)}
              </ul>
            )}
            {draggingFromFolder && <div className="root-drop-hint">Move to home list</div>}
          </div>
          {folders.map(folder => {
            const rows = visible.filter(s => s.folder === folder)
            return (
              <div key={folder} className="folder-block" data-folder-drop={folder}>
                <div
                  className={`dir-row dir-folder${dropOn === folder ? ' is-drop' : ''}`}
                  onDragEnter={enterFolder(folder)}
                  onDragOver={allowFolderDrop}
                  onDragLeave={leaveFolder(folder)}
                  onDrop={dropOnFolder(folder)}
                >
                  <button
                    type="button"
                    className="folder-toggle"
                    aria-expanded={!closedFolders.includes(folder)}
                    aria-label={closedFolders.includes(folder) ? `Expand ${folder}` : `Collapse ${folder}`}
                    onClick={() => setClosedFolders(v => v.includes(folder) ? v.filter(f => f !== folder) : [...v, folder])}
                  >
                    <span className="folder-toggle-icon"><MorphIcon
                      className="icon"
                      icon={closedFolders.includes(folder) ? chevronRight : chevronDown}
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
                        setClosedFolders(v => v.filter(f => f !== folder))
                        setAddingDocumentIn(folder)
                        setDocumentDraft('')
                      }}
                    >
                      +
                    </button>
                  )}
                  <span className="dir-rule" aria-hidden="true">{'- - - - '.repeat(24).trimEnd()}</span>
                </div>
                {!closedFolders.includes(folder) && rows.length > 0 && <ul className="recent-list folder-documents">{rows.map(documentItem)}</ul>}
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
