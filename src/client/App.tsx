import { useCallback, useEffect, useState } from 'react'
import { EditorView, type EditorHandle } from './EditorView'
import { StatusPill } from './StatusPill'
import { FrontmatterCard } from './FrontmatterCard'
import { FilenameInput } from './FilenameInput'
import { Sidebar } from './Sidebar'
import { HistoryPanel } from './HistoryPanel'
import { CommentsRail } from './CommentsRail'
import type { CommandItem } from './CommandMenu'
import { IconButton } from './IconButton'
import { Chrome, ToggleIcon } from './Chrome'
import { useTheme } from './useTheme'
import { IconArchive, IconComment, IconFrontmatter, IconHistory, IconHome, IconList, IconVisibility, IconPlus, IconTrash, lockIcon, unlockIcon } from './icons'
import type { SyncStatus } from './useSync'
import type { Comment } from '../server/comments'
import { fileStem } from '../shared/fileDisplay'
import { ConfirmAction } from './ConfirmAction'
import { createDocumentByName, postDocumentOp } from './documentActions'

const OUTLINE_KEY = 'leafy.outline'
const COMMENTS_KEY = 'leafy.comments'
const EDIT_KEY = 'leafy.edit'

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
      await postDocumentOp(fileStem(docPath), op, { path: docPath })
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
        message={`${fileStem(docPath)}.md will be moved to ${confirmOp === 'archive' ? 'Archive' : 'Trash'}. You can restore it later.`}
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

export { Landing } from './Landing'
