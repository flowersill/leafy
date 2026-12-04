import { Extension } from '@tiptap/core'
import { Plugin, TextSelection } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'

function exitLastCell(view: EditorView, key: string): boolean {
  const { doc, schema, selection } = view.state
  if (!(selection instanceof TextSelection) || !selection.empty) return false

  const { $from } = selection
  const { table, paragraph } = schema.nodes
  if ($from.depth < 4 || $from.node(1).type !== table) return false
  const currentTable = $from.node(1)
  const row = $from.node(2)
  if ($from.index(1) !== currentTable.childCount - 1 || $from.index(2) !== row.childCount - 1) return false
  if (key === 'ArrowDown' && !view.endOfTextblock('down')) return false

  const afterTable = $from.after(1)
  const tr = view.state.tr
  if (doc.nodeAt(afterTable)?.type !== paragraph) tr.insert(afterTable, paragraph.create())
  tr.setSelection(TextSelection.create(tr.doc, afterTable + 1))
  view.dispatch(tr.scrollIntoView())
  return true
}

export const TableExit = Extension.create({
  name: 'tableExit',
  priority: 110,

  addKeyboardShortcuts() {
    return {
      ArrowDown: () => exitLastCell(this.editor.view, 'ArrowDown'),
      Enter: () => exitLastCell(this.editor.view, 'Enter'),
    }
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        appendTransaction(transactions, _oldState, { doc, schema, tr }) {
          if (!transactions.some(transaction => transaction.docChanged)) return null
          const { table, paragraph } = schema.nodes
          doc.forEach((node, offset, index) => {
            const next = doc.maybeChild(index + 1)
            if (node.type === table && (!next || next.type === table)) {
              tr.insert(tr.mapping.map(offset + node.nodeSize), paragraph.create())
            }
          })
          return tr.docChanged ? tr : null
        },
      }),
    ]
  },
})
