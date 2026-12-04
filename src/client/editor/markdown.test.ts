import type { Editor } from '@tiptap/core'
import { createEditor, getMarkdown, setMarkdown } from './markdown'

/** Type as the user would, so Tiptap input rules run. */
function typeChars(ed: Editor, text: string) {
  ed.commands.focus()
  for (const ch of text) {
    const { from, to } = ed.state.selection
    const handled = ed.view.someProp('handleTextInput', (fn: any) => fn(ed.view, from, to, ch))
    if (!handled) ed.view.dispatch(ed.state.tr.insertText(ch, from, to))
  }
}

const CORPUS = [
  '# Title\n\nA paragraph with **bold** and *italic* and `code`.',
  '- one\n- two\n- three',
  '1. first\n2. second',
  '> a quote',
  '```js\nconst x = 1\n```',
  '| a | b |\n| --- | --- |\n| 1 | 2 |',
  '[link](https://example.com)',
  '---',
  '- [ ] open\n- [x] done',
]

it('round-trips a markdown corpus stably', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  for (const md of CORPUS) {
    setMarkdown(ed, md)
    const once = getMarkdown(ed)
    setMarkdown(ed, once)
    expect(getMarkdown(ed)).toBe(once)
  }
  ed.destroy()
})

it('preserves heading + paragraph structure', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  setMarkdown(ed, '# H\n\npara')
  expect(getMarkdown(ed)).toContain('# H')
  expect(getMarkdown(ed)).toContain('para')
  ed.destroy()
})

it('round-trips markdown task checkboxes', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  setMarkdown(ed, '- [ ] open\n- [x] done')
  const md = getMarkdown(ed)
  expect(md).toMatch(/\[ \]\s+open/)
  expect(md).toMatch(/\[x\]\s+done/)
  ed.destroy()
})

it('turns typed "- [ ] " into a checkbox, not a bullet', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  typeChars(ed, '- [ ] open')
  const md = getMarkdown(ed)
  expect(md).toMatch(/\[ \]\s+open/)
  expect(md).not.toMatch(/\\\[/)
  ed.destroy()
})

it('turns typed "[ ] " into a checkbox', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  typeChars(ed, '[ ] open')
  expect(getMarkdown(ed)).toMatch(/\[ \]\s+open/)
  ed.destroy()
})

it('keeps a writable paragraph after a terminal table without serializing extra blank lines', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  const table = '| Name | Count |\n| --- | --- |\n| Pens | 3 |\n'
  let markdown = table
  for (let i = 0; i < 3; i++) {
    setMarkdown(ed, markdown)
    expect(ed.state.doc.childCount).toBe(2)
    expect(ed.state.doc.lastChild?.type.name).toBe('paragraph')
    expect(ed.state.doc.lastChild?.content.size).toBe(0)
    markdown = getMarkdown(ed)
    expect(markdown).toBe(table)
  }
  ed.destroy()
})

it('provides a paragraph between adjacent tables with one blank line on disk', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  const table = '| Name | Count |\n| --- | --- |\n| Pens | 3 |\n'
  const markdown = table + '\n' + table
  setMarkdown(ed, markdown)
  expect(ed.state.doc.toJSON().content?.map((node: { type: string }) => node.type))
    .toEqual(['table', 'paragraph', 'table', 'paragraph'])
  expect(getMarkdown(ed)).toBe(markdown)
  ed.destroy()
})
