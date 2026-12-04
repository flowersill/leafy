import type { Editor } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

export const commentHighlightKey = new PluginKey<DecorationSet>('commentHighlight')
export const FOCUS_COMMENT_EVENT = 'leafy-focus-comment'

export const findInDoc = (editor: Editor, text: string): { from: number; to: number } | null => {
  let hit: { from: number; to: number } | null = null
  editor.state.doc.descendants((node, pos) => {
    if (hit) return false
    if (node.isText && node.text) {
      const i = node.text.indexOf(text)
      if (i >= 0) hit = { from: pos + i, to: pos + i + text.length }
    }
    return !hit
  })
  return hit
}

type HighlightRange = { from: number; to: number; id?: string }

export function commentHighlightPlugin(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key: commentHighlightKey,
    state: {
      init: () => DecorationSet.empty,
      apply(tr, set) {
        set = set.map(tr.mapping, tr.doc)
        const ranges = tr.getMeta('commentHighlights') as HighlightRange[] | undefined
        if (ranges)
          set = DecorationSet.create(
            tr.doc,
            ranges
              .filter(r => r.to > r.from)
              .map(r =>
                Decoration.inline(
                  r.from,
                  r.to,
                  { class: 'comment-highlight', ...(r.id ? { 'data-comment-id': r.id } : {}) },
                  r.id ? { commentId: r.id } : {},
                ),
              ),
          )
        return set
      },
    },
    props: {
      decorations: state => commentHighlightKey.getState(state),
      handleClick(view, pos, event) {
        if (event.button !== 0) return false
        const set = commentHighlightKey.getState(view.state)
        if (!set) return false
        const hits = set.find(pos, pos).filter(d => d.spec.commentId)
        if (!hits.length) return false
        hits.sort((a, b) => a.to - a.from - (b.to - b.from))
        view.dom.dispatchEvent(
          new CustomEvent(FOCUS_COMMENT_EVENT, { detail: hits[0].spec.commentId, bubbles: true }),
        )
        return false
      },
    },
  })
}

export function paintCommentHighlights(
  editor: Editor,
  comments: { id: string; resolved: boolean; anchorText: string }[],
  pendingAnchor?: string | null,
) {
  const ranges: HighlightRange[] = []
  for (const c of comments) {
    if (c.resolved || !c.anchorText) continue
    const hit = findInDoc(editor, c.anchorText)
    if (hit) ranges.push({ ...hit, id: c.id })
  }
  if (pendingAnchor) {
    const hit = findInDoc(editor, pendingAnchor)
    if (hit) ranges.push(hit)
  }
  editor.view.dispatch(editor.state.tr.setMeta('commentHighlights', ranges))
}
