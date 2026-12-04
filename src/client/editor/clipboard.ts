import { Extension } from '@tiptap/core'
import type { Editor } from '@tiptap/core'
import { DOMParser as PMDOMParser, Slice } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'

function elementFromHtml(html: string): HTMLElement {
  return new window.DOMParser().parseFromString(html, 'text/html').body
}

/** Inline backticks and asterisks alone are too common in ordinary prose. */
export function looksLikeMarkdown(text: string): boolean {
  return (
    /^ {0,3}#{1,6}[ \t]+\S/m.test(text) ||
    /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ {0,3}\1[ \t]*$/m.test(text) ||
    /^ {0,3}(?:[-*+]|1[.)])[ \t]+\S/m.test(text) ||
    /^ {0,3}>[ \t]+\S/m.test(text) ||
    /^\S[^\n]*\n {0,3}(?:={2,}|-{2,})[ \t]*$/m.test(text) ||
    /^.*\|.*\n[ \t]*\|?[ \t]*:?-{3,}:?[ \t]*\|[ \t]*:?-{3,}/m.test(text) ||
    /\[[^\]\n]+\]\([^)\n]+\)/.test(text)
  )
}

function plainTextBlocks(text: string): HTMLElement {
  const body = document.createElement('div')
  for (const block of text.split(/\n{2,}/)) {
    const paragraph = document.createElement('p')
    block.split('\n').forEach((line, i) => {
      if (i > 0) paragraph.appendChild(document.createElement('br'))
      paragraph.appendChild(document.createTextNode(line))
    })
    body.appendChild(paragraph)
  }
  return body
}

function normalizeWordLists(body: HTMLElement) {
  let list: HTMLElement | undefined
  for (const paragraph of body.querySelectorAll<HTMLElement>('p[style*="mso-list" i]')) {
    const marker = paragraph.querySelector<HTMLElement>('[style*="mso-list:Ignore" i]')
    if (!marker) continue
    const number = /^\s*(\d+)[.)]/.exec(marker.textContent ?? '')
    const tag = number ? 'ol' : 'ul'
    if (!list || list.localName !== tag || list.nextElementSibling !== paragraph) {
      list = body.ownerDocument.createElement(tag)
      if (number) list.setAttribute('start', number[1])
      paragraph.before(list)
    }
    marker.remove()
    const item = body.ownerDocument.createElement('li')
    list.appendChild(item)
    item.appendChild(paragraph)
  }
}

function normalizeTable(table: HTMLTableElement) {
  // Markdown tables use the first row as a header and one line per cell.
  const rows = Array.from(table.rows)
  const width = Math.max(0, ...rows.map(row => row.cells.length))
  rows.forEach((row, index) => {
    const cells = Array.from(row.cells)
    for (let column = 0; column < width; column++) {
      const cell = cells[column]
      const replacement = table.ownerDocument.createElement(index === 0 ? 'th' : 'td')
      if (cell) {
        const block = cell.childNodes.length === 1 && cell.firstElementChild?.matches('p,div')
          ? cell.firstElementChild : cell
        if (block.querySelector('p,div,br,ul,ol,table,pre,blockquote')) {
          replacement.textContent = Array.from(block.childNodes, node => node.textContent?.trim())
            .filter(Boolean).join(' ')
        } else {
          replacement.append(...block.childNodes)
        }
        cell.replaceWith(replacement)
      } else {
        row.appendChild(replacement)
      }
    }
  })
}

function cleanHtml(body: HTMLElement): HTMLElement {
  body.querySelectorAll('script,style,meta,link,iframe,object,svg,[hidden],[aria-hidden="true"]').forEach(el => el.remove())
  normalizeWordLists(body)
  for (const el of body.querySelectorAll<HTMLElement>('*')) {
    if (el.style?.display === 'none' || el.style?.visibility === 'hidden') {
      el.remove()
      continue
    }
    // Word uses paragraph classes for headings. Docs often uses styled spans for marks.
    const heading = el.nodeName === 'P' && /\bMsoHeading([1-4])\b/i.exec(el.className)
    const weight = el.style?.fontWeight
    const emphasis = el.style?.fontStyle
    for (const { name } of Array.from(el.attributes)) {
      if (!['href', 'start'].includes(name)) el.removeAttribute(name)
    }
    if (weight) el.style.fontWeight = weight
    if (emphasis) el.style.fontStyle = emphasis
    if (heading) {
      const replacement = body.ownerDocument.createElement(`h${heading[1]}`)
      replacement.append(...el.childNodes)
      el.replaceWith(replacement)
    }
  }
  body.querySelectorAll('table').forEach(normalizeTable)
  return body
}

function pasteExternal(editor: Editor, view: EditorView, event: ClipboardEvent): boolean {
  const data = event.clipboardData
  if (!data || view.state.selection.$from.parent.type.spec.code) return false

  // ProseMirror tracks Shift during the keyboard paste gesture.
  const plain = (event as ClipboardEvent & { shiftKey?: boolean }).shiftKey ||
    (view as EditorView & { input?: { shiftKey?: boolean } }).input?.shiftKey
  const text = data.getData('text/plain').replace(/\r\n?/g, '\n')
  const html = plain && text ? '' : data.getData('text/html')
  const body = html ? elementFromHtml(html) : null
  if (body?.querySelector('[data-pm-slice]')) return false

  const parser = PMDOMParser.fromSchema(editor.schema)
  const { serializer, parser: markdownParser } = editor.storage.markdown
  const source = !plain && looksLikeMarkdown(text)
    ? text
    : serializer.serialize(parser.parse(body ? cleanHtml(body) : plainTextBlocks(text)).content)
  const markdown = source.trim() ? source : serializer.serialize(parser.parse(plainTextBlocks(text)).content)
  if (!markdown.trim()) return false

  const blocks = parser.parse(elementFromHtml(markdownParser.parse(markdown)))
  // The markdown parser already applied formatting. Tiptap paste rules would reinterpret escaped text.
  view.dispatch(view.state.tr.replaceSelection(new Slice(blocks.content, 0, 0))
    .setMeta('paste', true).scrollIntoView())
  return true
}

export const MarkdownClipboard = Extension.create({
  name: 'leafyMarkdownClipboard',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('leafyMarkdownClipboard'),
        props: {
          handlePaste: (view, event) => pasteExternal(this.editor, view, event),
        },
      }),
    ]
  },
})
