import { useEffect, useRef, useState } from 'react'
import type { Editor } from '@tiptap/core'
import { MorphIcon } from 'morphicons/react'
import { RichTextEditor } from '@rtecn/editor'
import { TableHoverOverlay } from './extensions/table/table-hover-overlay'
import { TableToolbar } from './extensions/table/toolbar'
import { createEditor } from './editor/markdown'
import { paintCommentHighlights, FOCUS_COMMENT_EVENT } from './editor/commentHighlight'
import { createSyncController, type SyncStatus } from './useSync'
import { wsUrl } from '../shared/wsUrl'
import type { Theme } from '../shared/theme'
import type { Comment } from '../server/comments'
import { chevronRight, IconClose, IconComment } from './icons'
import { LinkPreview } from './LinkPreview'
import { LinkControl } from './LinkControl'
import { prefersReducedMotion } from './motion'
import { loadSettings } from './settings'

export interface EditorHandle {
  editor: Editor
  setFrontmatter: (fm: string | null) => void
}

interface Bubble {
  x: number
  y: number
  text: string
}

const chevronLeft = 'M15 6l-6 6 6 6'

function EditorToolbar({ editor }: { editor: Editor }) {
  const [open, setOpen] = useState(() => !loadSettings().startEditorToolsCollapsed)
  const [shown, setShown] = useState(open)
  const [phase, setPhase] = useState<'in' | 'out' | 'idle'>('idle')
  const toggle = () => {
    if (open) {
      setOpen(false)
      if (prefersReducedMotion()) {
        setShown(false)
        setPhase('idle')
        return
      }
      setPhase('out')
      return
    }
    setShown(true)
    setOpen(true)
    setPhase(prefersReducedMotion() ? 'idle' : 'in')
  }

  return (
    <div className="editor-tools">
      {shown && (
        <div
          className={`editor-tools-slide${phase === 'in' ? ' is-in' : phase === 'out' ? ' is-out' : ''}`}
          onAnimationEnd={e => {
            if (e.target !== e.currentTarget) return
            if (phase === 'out') {
              setShown(false)
              setPhase('idle')
              return
            }
            if (phase === 'in') setPhase('idle')
          }}
        >
          <button
            type="button"
            className="editor-tools-toggle"
            aria-label="Collapse toolbar"
            onMouseDown={e => e.preventDefault()}
            onClick={toggle}
          >
            <IconClose />
          </button>
          <RichTextEditor editor={editor} variant="subtle" className="editor-toolbar" labels={{ h1ControlLabel: 'Heading' }}>
            <RichTextEditor.Toolbar>
              <RichTextEditor.ControlsGroup>
                <RichTextEditor.Bold />
                <RichTextEditor.Italic />
                <RichTextEditor.Code />
                <LinkControl editor={editor} />
                <RichTextEditor.H1 />
                <RichTextEditor.BulletList />
                <RichTextEditor.OrderedList />
                <TableToolbar editor={editor} />
              </RichTextEditor.ControlsGroup>
            </RichTextEditor.Toolbar>
          </RichTextEditor>
        </div>
      )}
      <button
        type="button"
        className="editor-tools-toggle editor-tools-chevron"
        aria-expanded={open}
        aria-label={open ? 'Toolbar expanded' : 'Expand toolbar'}
        onMouseDown={e => e.preventDefault()}
        onClick={toggle}
      >
        <MorphIcon className="icon" icon={open ? chevronRight : chevronLeft} color="currentColor" strokeWidth={1.75} />
      </button>
    </div>
  )
}

function MarkControls({ editor }: { editor: Editor }) {
  return (
    <RichTextEditor editor={editor} variant="subtle" className="editor-toolbar bubble-toolbar">
      <RichTextEditor.Toolbar>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.Bold />
          <RichTextEditor.Italic />
          <RichTextEditor.Code />
          <LinkControl editor={editor} />
        </RichTextEditor.ControlsGroup>
      </RichTextEditor.Toolbar>
    </RichTextEditor>
  )
}

export function EditorView({
  docId,
  editable,
  comments,
  pendingAnchor,
  onReady,
  onStatus,
  onFrontmatter,
  onComments,
  onCommentAnchor,
  onFocusComment,
  onTheme,
  onPath,
}: {
  docId: string
  editable: boolean
  comments: Comment[]
  pendingAnchor: string | null
  onReady: (h: EditorHandle) => void
  onStatus: (s: SyncStatus) => void
  onFrontmatter: (fm: string | null) => void
  onComments: (comments: unknown[]) => void
  onCommentAnchor: (text: string) => void
  onFocusComment: (id: string) => void
  onTheme?: (theme: Theme) => void
  onPath?: (path: string) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const editorRef = useRef<Editor | null>(null)
  const commentsRef = useRef(comments)
  const pendingRef = useRef(pendingAnchor)
  commentsRef.current = comments
  pendingRef.current = pendingAnchor
  const onFocusCommentRef = useRef(onFocusComment)
  onFocusCommentRef.current = onFocusComment
  const [bubble, setBubble] = useState<Bubble | null>(null)
  const [bubbleShown, setBubbleShown] = useState<Bubble | null>(null)
  const [bubblePhase, setBubblePhase] = useState<'in' | 'out' | 'idle'>('idle')
  const bubbleShownRef = useRef<Bubble | null>(null)
  const bubblePhaseRef = useRef(bubblePhase)
  bubblePhaseRef.current = bubblePhase
  const [editor, setEditor] = useState<Editor | null>(null)

  useEffect(() => {
    const reduce = prefersReducedMotion()
    if (bubble) {
      const opening = !bubbleShownRef.current || bubblePhaseRef.current === 'out'
      bubbleShownRef.current = bubble
      setBubbleShown(bubble)
      if (opening) setBubblePhase(reduce ? 'idle' : 'in')
      return
    }
    if (!bubbleShownRef.current) return
    if (reduce) {
      bubbleShownRef.current = null
      setBubbleShown(null)
      setBubblePhase('idle')
      return
    }
    setBubblePhase('out')
  }, [bubble])

  useEffect(() => {
    const editor = createEditor(host.current!)
    editorRef.current = editor
    setEditor(editor)
    const ctl = createSyncController({
      editor,
      makeSocket: () => new WebSocket(wsUrl(location.protocol, location.host, docId)) as any,
      onStatus,
      onFrontmatter,
      onComments,
      onTheme,
      onPath,
    })
    editor.on('selectionUpdate', ({ editor: ed }) => {
      const { from, to, empty } = ed.state.selection
      if (empty || to - from < 2) {
        setBubble(null)
        return
      }
      const text = ed.state.doc.textBetween(from, to, '\n').trim()
      if (!text) {
        setBubble(null)
        return
      }
      const coords = (ed as Editor).view.coordsAtPos(from)
      setBubble({ x: coords.left, y: coords.top - 54, text })
    })
    const onNativeSelectionChange = () => {
      if (editor.isEditable) return
      const selection = document.getSelection()
      const root = editor.view.dom
      if (!selection || selection.isCollapsed || !selection.anchorNode || !selection.focusNode ||
          !root.contains(selection.anchorNode) || !root.contains(selection.focusNode)) {
        setBubble(null)
      }
    }
    document.addEventListener('selectionchange', onNativeSelectionChange)
    editor.on('transaction', ({ transaction }) => {
      if (transaction.docChanged && !transaction.getMeta('remoteMerge')) ctl.noteLocalEdit()
      if (transaction.docChanged && !transaction.getMeta('commentHighlights')) {
        queueMicrotask(() => {
          if (editorRef.current)
            paintCommentHighlights(editorRef.current, commentsRef.current, pendingRef.current)
        })
      }
    })
    ctl.start()
    onReady({ editor, setFrontmatter: fm => ctl.setFrontmatter(fm) })
    paintCommentHighlights(editor, commentsRef.current, pendingRef.current)
    const onFocus = (e: Event) => {
      const id = (e as CustomEvent<string>).detail
      if (id) onFocusCommentRef.current(id)
    }
    editor.view.dom.addEventListener(FOCUS_COMMENT_EVENT, onFocus)
    return () => {
      document.removeEventListener('selectionchange', onNativeSelectionChange)
      editor.view.dom.removeEventListener(FOCUS_COMMENT_EVENT, onFocus)
      editorRef.current = null
      setEditor(null)
      ctl.stop()
      editor.destroy()
    }
  }, [docId])

  useEffect(() => {
    const editor = editorRef.current
    if (editor) paintCommentHighlights(editor, comments, pendingAnchor)
  }, [comments, pendingAnchor])

  return (
    <>
      {bubbleShown && editor && (
        <div
          className={`selection-bubble${bubblePhase === 'in' ? ' is-opening' : bubblePhase === 'out' ? ' is-closing' : ''}`}
          style={{ left: bubbleShown.x, top: bubbleShown.y }}
          onAnimationEnd={e => {
            if (e.target !== e.currentTarget) return
            if (bubblePhase === 'out') {
              bubbleShownRef.current = null
              setBubbleShown(null)
              setBubblePhase('idle')
              return
            }
            if (bubblePhase === 'in') setBubblePhase('idle')
          }}
        >
          {editable && <MarkControls editor={editor} />}
          <button
            type="button"
            className="comment-bubble"
            aria-label="Add comment"
            title="Add comment"
            onMouseDown={e => {
              e.preventDefault()
              onCommentAnchor(bubbleShown.text)
              setBubble(null)
            }}
          >
            <IconComment />
            Add comment
          </button>
        </div>
      )}
      <div className="editor-block">
        <div className="editor-surface">
          <div
            className="editor-host"
            ref={host}
            onClick={event => {
              const editor = editorRef.current
              if (!editor?.isEditable || !editor.state.selection.empty) return
              const root = editor.view.dom
              if (event.target !== root && event.target !== event.currentTarget) return
              const lastBlock = root.lastElementChild
              const { doc, schema } = editor.state
              const endsAfterTable = doc.lastChild?.type === schema.nodes.paragraph &&
                doc.lastChild.content.size === 0 &&
                doc.maybeChild(doc.childCount - 2)?.type === schema.nodes.table
              const lastContent = endsAfterTable ? lastBlock?.previousElementSibling : lastBlock
              if (!lastContent || event.clientY > lastContent.getBoundingClientRect().bottom) {
                editor.commands.focus('end')
              }
            }}
          />
          {editor && editable && <TableHoverOverlay editor={editor} />}
          {editor && <LinkPreview editor={editor} />}
        </div>
        {editor && editable && <EditorToolbar editor={editor} />}
      </div>
    </>
  )
}
