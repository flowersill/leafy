import { Extension, InputRule } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Link from '@tiptap/extension-link'
import { Table } from '../extensions/table'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import { Fragment, type Node as PMNode } from '@tiptap/pm/model'
import { findWrapping } from '@tiptap/pm/transform'
import { Markdown } from 'tiptap-markdown'
import { MarkdownClipboard } from './clipboard'
import { TableExit } from './tableExit'
import { highlightPlugin } from './highlight'
import { commentHighlightPlugin } from './commentHighlight'
import { linkSelectionPlugin } from './linkSelection'

const AgentHighlight = Extension.create({
  name: 'agentHighlight',
  addProseMirrorPlugins: () => [highlightPlugin()],
})

const CommentHighlight = Extension.create({
  name: 'commentHighlight',
  addProseMirrorPlugins: () => [commentHighlightPlugin()],
})

const LinkEditorSelection = Extension.create({
  name: 'linkEditorSelection',
  addProseMirrorPlugins: () => [linkSelectionPlugin()],
})

const checkboxMarker = /^\s*(\[([( |x])?\])\s$/

function checkboxInputRule() {
  return new InputRule({
    find: checkboxMarker,
    handler: ({ state, range, match }) => {
      const checked = match[match.length - 1] === 'x'
      const { schema } = state
      const tr = state.tr.delete(range.from, range.to)
      const $from = tr.selection.$from
      for (let d = $from.depth; d > 0; d--) {
        if ($from.node(d).type.name === 'taskItem') return null
      }
      let listItemDepth = -1
      let listDepth = -1
      for (let d = $from.depth; d > 0; d--) {
        const name = $from.node(d).type.name
        if (name === 'listItem') listItemDepth = d
        if (name === 'bulletList' || name === 'orderedList') listDepth = d
      }
      if (listItemDepth > 0 && listDepth > 0) {
        const listPos = $from.before(listDepth)
        const listNode = $from.node(listDepth)
        const currentItemPos = $from.before(listItemDepth)
        const items: PMNode[] = []
        listNode.forEach((child, offset) => {
          const childPos = listPos + 1 + offset
          const isCurrent = childPos === currentItemPos
          items.push(
            schema.nodes.taskItem.create(
              { checked: isCurrent ? checked : Boolean(child.attrs.checked) },
              child.content,
            ),
          )
        })
        tr.replaceWith(listPos, listPos + listNode.nodeSize, schema.nodes.taskList.create(null, Fragment.from(items)))
        return
      }
      const blockRange = $from.blockRange()
      const wrapping = blockRange && findWrapping(blockRange, schema.nodes.taskItem, { checked })
      if (!wrapping) return null
      tr.wrap(blockRange, wrapping)
    },
  })
}

export const buildExtensions = () => [
  StarterKit.configure({ heading: { levels: [1, 2, 3, 4] } }),
  Link.configure({ openOnClick: false }),
  Table,
  TableExit,
  TaskList,
  TaskItem.extend({
    addInputRules() {
      return [checkboxInputRule()]
    },
  }).configure({ nested: true }),
  Markdown.configure({
    html: false,
    tightLists: true,
    linkify: true,
    breaks: false,
    transformPastedText: false,
    transformCopiedText: true,
  }),
  MarkdownClipboard,
  AgentHighlight,
  CommentHighlight,
  LinkEditorSelection,
]
