import { useEffect, useState, type CSSProperties } from 'react'
import type { Editor } from '@tiptap/core'
import type { Comment } from '../server/comments'
import { findInDoc } from './editor/commentHighlight'

const byline = (author: string, name?: string) => {
  const n = name?.trim()
  if (n && n !== 'you') return n
  return author === 'you' ? 'user' : n || author
}

export function CommentsRail({
  docId,
  comments,
  editor,
  pendingAnchor,
  focusCommentId,
  onClearPendingAnchor,
}: {
  docId: string
  comments: Comment[]
  editor: Editor | null
  pendingAnchor: string | null
  focusCommentId: string | null
  onClearPendingAnchor: () => void
}) {
  const [draft, setDraft] = useState('')
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({})
  const [showResolved, setShowResolved] = useState(false)
  const [railWidth, setRailWidth] = useState<number | null>(null)
  const clampWidth = (width: number) => Math.max(220, Math.min(width, window.innerWidth - 160))

  const post = (path: string, body: unknown) =>
    fetch(`/api/docs/${docId}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })

  const submitComment = async () => {
    if (!draft.trim() || !pendingAnchor) return
    await post('/comments', { anchorText: pendingAnchor, body: draft.trim(), author: 'you' })
    setDraft('')
    onClearPendingAnchor()
  }

  const submitReply = async (id: string) => {
    const body = replyDrafts[id]?.trim()
    if (!body) return
    await post(`/comments/${id}/replies`, { body, author: 'you' })
    setReplyDrafts(d => ({ ...d, [id]: '' }))
  }

  const removeComment = (id: string) => {
    fetch(`/api/docs/${docId}/comments/${id}`, { method: 'DELETE' }).catch(() => {})
  }

  const jumpTo = (c: Comment) => {
    if (!editor) return
    const hit = findInDoc(editor, c.anchorText)
    if (!hit) return
    editor.chain().focus().setTextSelection({ from: hit.from, to: hit.to }).scrollIntoView().run()
  }

  const visible = comments.filter(c => showResolved || !c.resolved)

  useEffect(() => {
    if (!focusCommentId) return
    const el = document.querySelector(`.comments-rail [data-comment-id="${CSS.escape(focusCommentId)}"]`)
    if (!(el instanceof HTMLElement)) return
    requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest' }))
  }, [focusCommentId, visible])

  return (
    <aside className="comments-rail" style={railWidth === null ? undefined : { '--comments-width': `${railWidth}px` } as CSSProperties}>
      <div
        className="comments-resize"
        role="separator"
        aria-label="Resize comments panel"
        aria-orientation="vertical"
        aria-valuemin={220}
        aria-valuemax={typeof window === 'undefined' ? 600 : Math.max(220, window.innerWidth - 160)}
        aria-valuenow={railWidth ?? 300}
        tabIndex={0}
        onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) setRailWidth(clampWidth(window.innerWidth - e.clientX)) }}
        onKeyDown={e => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
          e.preventDefault()
          const currentWidth = e.currentTarget.parentElement!.getBoundingClientRect().width
          const delta = e.key === 'ArrowLeft' ? 20 : -20
          setRailWidth(width => clampWidth((width ?? currentWidth) + delta))
        }}
      />
      <h3>
        Comments
        <span className="rail-heading-actions">
          {comments.some(c => c.resolved) && (
            <button type="button" className="rail-toggle" onClick={() => setShowResolved(v => !v)}>
              {showResolved ? 'Hide resolved' : 'Show resolved'}
            </button>
          )}
        </span>
      </h3>
      {pendingAnchor && (
        <div className="comment-form">
          <blockquote>{pendingAnchor.length > 120 ? `${pendingAnchor.slice(0, 120)}…` : pendingAnchor}</blockquote>
          <textarea
            autoFocus
            placeholder="Comment"
            aria-label="Comment"
            value={draft}
            rows={3}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submitComment()
            }}
          />
          <div className="comment-form-actions">
            <button type="button" className="restore" onClick={submitComment}>
              Add comment
            </button>
            <button type="button" className="rail-toggle" onClick={onClearPendingAnchor}>
              Cancel
            </button>
          </div>
        </div>
      )}
      <ul className="comment-list">
        {visible.map(c => {
          const anchored = editor ? !!findInDoc(editor, c.anchorText) : true
          return (
            <li
              key={c.id}
              data-comment-id={c.id}
              className={[
                c.resolved ? 'resolved' : '',
                c.author === 'agent' ? 'from-agent' : '',
                focusCommentId === c.id ? 'is-focused' : '',
              ].join(' ')}
            >
              <button type="button" className="comment-delete" aria-label="Delete comment" onClick={() => removeComment(c.id)}>
                ×
              </button>
              {c.anchorText ? (
                <blockquote onClick={() => jumpTo(c)} title={anchored ? 'Jump to text' : 'Original text was edited away'}>
                  {c.anchorText.length > 80 ? `${c.anchorText.slice(0, 80)}…` : c.anchorText}
                  {!anchored && <span className="unanchored"> (text changed)</span>}
                </blockquote>
              ) : (
                <blockquote className="general">Whole doc</blockquote>
              )}
              <p>
                <strong className={`author-${c.author}`}>{byline(c.author, c.name)}:</strong> {c.body}
              </p>
              {c.replies.map((r, i) => (
                <p key={i} className="reply">
                  <strong className={`author-${r.author}`}>{byline(r.author, r.name)}:</strong> {r.body}
                </p>
              ))}
              {!c.resolved && (
                <div className="comment-actions">
                  <input
                    placeholder="Reply…"
                    value={replyDrafts[c.id] ?? ''}
                    onChange={e => setReplyDrafts(d => ({ ...d, [c.id]: e.target.value }))}
                    onKeyDown={e => {
                      if (e.key === 'Enter') submitReply(c.id)
                    }}
                  />
                  <button type="button" className="rail-toggle" onClick={() => post(`/comments/${c.id}/resolve`, { author: 'you' })}>
                    Resolve
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </aside>
  )
}
