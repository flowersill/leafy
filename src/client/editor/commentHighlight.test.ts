import { createEditor, setMarkdown } from './markdown'
import {
  FOCUS_COMMENT_EVENT,
  commentHighlightKey,
  findInDoc,
  paintCommentHighlights,
} from './commentHighlight'

it('clicking highlighted text reports that comment id', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  setMarkdown(ed, 'hello world')
  paintCommentHighlights(ed, [{ id: 'c1', resolved: false, anchorText: 'hello' }])
  const hit = findInDoc(ed, 'hello')
  expect(hit).not.toBeNull()
  const set = commentHighlightKey.getState(ed.state)
  expect(set?.find(hit!.from, hit!.to).some(d => d.spec.commentId === 'c1')).toBe(true)

  const seen: string[] = []
  ed.view.dom.addEventListener(FOCUS_COMMENT_EVENT, e => {
    seen.push((e as CustomEvent<string>).detail)
  })
  const event = new MouseEvent('click', { button: 0, bubbles: true })
  ed.view.someProp('handleClick', f => f(ed.view, hit!.from + 1, event))
  expect(seen).toEqual(['c1'])
  ed.destroy()
})
