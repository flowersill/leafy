import { Slice } from '@tiptap/pm/model'
import { createEditor, getMarkdown, setMarkdown } from './markdown'
import { looksLikeMarkdown } from './clipboard'

function clipboardEvent(text: string, html = '') {
  return {
    clipboardData: {
      getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? text : ''),
    },
    preventDefault() {},
    shiftKey: false,
  } as unknown as ClipboardEvent
}

function copiedText(ed: ReturnType<typeof createEditor>): string {
  ed.commands.selectAll()
  const slice = ed.state.selection.content()
  return ed.view.someProp('clipboardTextSerializer', f => f(slice, ed.view)) ?? ''
}

function pasteLikeBrowser(
  ed: ReturnType<typeof createEditor>,
  text: string,
  html: string | null = null,
  preferPlain = false,
) {
  const event = clipboardEvent(text, html ?? '')
  if (preferPlain) Object.assign(event, { shiftKey: true })
  if (ed.view.someProp('handlePaste', f => f(ed.view, event, Slice.empty))) return
  throw new Error('Expected the external clipboard pipeline to handle the paste')
}

it('treats headings, lists, links, and fences as markdown', () => {
  expect(looksLikeMarkdown('# Title\n\npara')).toBe(true)
  expect(looksLikeMarkdown('- one\n- two')).toBe(true)
  expect(looksLikeMarkdown('1. first')).toBe(true)
  expect(looksLikeMarkdown('> quoted')).toBe(true)
  expect(looksLikeMarkdown('```js\nconst x = 1\n```')).toBe(true)
  expect(looksLikeMarkdown('see [link](https://example.com)')).toBe(true)
  expect(looksLikeMarkdown('a **bold** word')).toBe(false)
  expect(looksLikeMarkdown('use `code` here')).toBe(false)
  expect(looksLikeMarkdown('| a | b |\n| --- | --- |')).toBe(true)
  expect(looksLikeMarkdown('just a sentence.')).toBe(false)
  expect(looksLikeMarkdown('hello\nworld')).toBe(false)
  expect(looksLikeMarkdown('')).toBe(false)
})

it('copies a selection as markdown, not unformatted text', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  setMarkdown(ed, '# Title\n\nA paragraph with **bold** and `code`.\n\n- one\n- two')
  const text = copiedText(ed)
  expect(text).toContain('# Title')
  expect(text).toContain('**bold**')
  expect(text).toContain('`code`')
  expect(text).toMatch(/- one/)
  expect(text).toMatch(/- two/)
  ed.destroy()
})

it('parses pasted markdown source into structure', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  pasteLikeBrowser(ed, '# Hello\n\nA **bold** word')
  const md = getMarkdown(ed)
  expect(md).toContain('# Hello')
  expect(md).toContain('**bold**')
  ed.destroy()
})

it('prefers markdown source over foreign HTML on the clipboard', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  pasteLikeBrowser(ed, '# From VS Code\n\n- alpha\n- beta', '<span class="mtk1"># From VS Code</span>')
  const md = getMarkdown(ed)
  expect(md).toContain('# From VS Code')
  expect(md).toMatch(/- alpha/)
  expect(md).toMatch(/- beta/)
  ed.destroy()
})

it('keeps rich HTML structure when the text is not markdown', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  pasteLikeBrowser(ed, 'Docs title', '<h1>Docs title</h1>')
  expect(getMarkdown(ed)).toMatch(/^#\s+Docs title/m)
  ed.destroy()
})

it('does not steal in-editor ProseMirror slice pastes', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  const handled = ed.view.someProp('handlePaste', f =>
    f(ed.view, clipboardEvent('# would look like md', '<p data-pm-slice="1 1 []">keep html path</p>'), Slice.empty),
  )
  expect(handled).toBeFalsy()
  setMarkdown(ed, 'BeforeAfter')
  ed.commands.setTextSelection(7)
  ed.view.pasteHTML('<p data-pm-slice="1 1 []"><strong>pasted</strong></p>')
  expect(getMarkdown(ed)).toBe('Before**pasted**After')
  ed.destroy()
})

it('does not turn a single newline in raw text into a blank paragraph', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  pasteLikeBrowser(ed, 'hello\nworld')
  expect(getMarkdown(ed)).not.toMatch(/hello\n\nworld/)
  ed.destroy()
})

it('converts Docs-style rich HTML to markdown without its wrapper or styles', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  pasteLikeBrowser(ed, 'Review **stars** and `code`\nFollow up', `
    <b id="docs-internal-guid-copy" style="font-weight:normal">
      <p style="line-height:1.38">
        <span style="font-weight:700;color:red">Review</span> **stars** and \`code\`
      </p>
      <ul><li><p><span style="font-style:italic">Follow up</span></p></li></ul>
    </b>
  `)
  expect(ed.state.doc.firstChild?.firstChild?.marks[0].type.name).toBe('bold')
  expect(ed.state.doc.firstChild?.textContent).toBe('Review **stars** and `code`')
  expect(getMarkdown(ed)).toMatch(/- \*Follow up\*/)
  expect(getMarkdown(ed)).not.toMatch(/docs-internal|color:red/)
  ed.destroy()
})

it('converts Word headings and marks while discarding hidden app cruft', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  pasteLikeBrowser(ed, 'Project notes\nSecond paragraph', `
    <!--StartFragment-->
    <p class="MsoHeading2" style="color:#000">Project notes</p>
    <p class="MsoNormal"><span style="font-style:italic">Second paragraph</span>
      <span style="display:none">hidden field</span><o:p></o:p>
    </p>
    <!--EndFragment-->
  `)
  expect(getMarkdown(ed)).toBe('## Project notes\n\n*Second paragraph*')
  ed.destroy()
})

it('preserves literal inline punctuation in casual text', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  const text = 'Type `code` or use **stars** as written.'
  pasteLikeBrowser(ed, text)
  expect(ed.state.doc.firstChild?.textContent).toBe(text)
  expect(ed.state.doc.firstChild?.firstChild?.marks).toEqual([])
  expect(getMarkdown(ed)).toContain('\\*\\*stars')
  ed.destroy()
})

it('inserts HTML paragraphs as closed blocks inside an existing paragraph', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  setMarkdown(ed, 'BeforeAfter')
  ed.commands.setTextSelection(7)
  pasteLikeBrowser(ed, 'First\nSecond', '<div>First</div><div>Second</div>')
  expect(getMarkdown(ed)).toBe('Before\n\nFirst\n\nSecond\n\nAfter')
  ed.destroy()
})

it('keeps a blank line when the pasted text actually has one', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  pasteLikeBrowser(ed, 'hello\n\nworld')
  expect(getMarkdown(ed)).toMatch(/hello\n\nworld/)
  ed.destroy()
})

it('does not add blank lines on shift-paste of raw text', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  pasteLikeBrowser(ed, 'hello\nworld', '<div>hello</div><div>world</div>', true)
  expect(getMarkdown(ed)).not.toMatch(/hello\n\nworld/)
  ed.destroy()
})

it('converts Word list paragraphs to list items without keeping the bullet glyphs', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  pasteLikeBrowser(ed, '• First\n• Second', `
    <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1">
      <span style="mso-list:Ignore">•&nbsp;</span><strong>First</strong>
    </p>
    <p class="MsoListParagraph" style="mso-list:l0 level1 lfo1">
      <span style="mso-list:Ignore">•&nbsp;</span>Second
    </p>
  `)
  expect(ed.state.doc.childCount).toBe(1)
  expect(ed.state.doc.firstChild?.childCount).toBe(2)
  expect(getMarkdown(ed)).toMatch(/^- \*\*First\*\*\n+- Second$/)
  ed.destroy()
})

it('converts an HTML table without header cells to a Markdown table', () => {
  const ed = createEditor(null, { onUpdate: () => {} })
  pasteLikeBrowser(ed, '', `
    <table><tbody>
      <tr><td><p>Item</p></td><td><p>Count</p></td></tr>
      <tr><td><p><em>Pens</em></p></td><td><p>3</p></td></tr>
    </tbody></table>
  `)
  expect(getMarkdown(ed).trim()).toBe('| Item | Count |\n| --- | --- |\n| *Pens* | 3 |')
  ed.destroy()
})
