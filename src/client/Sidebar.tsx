import { useEffect, useState } from 'react'
import type { Editor } from '@tiptap/core'
import { DocBlock } from './FrontmatterCard'
import { extractOutline, type OutlineEntry } from './outline'

export function Sidebar({ editor }: { editor: Editor | null }) {
  const [outline, setOutline] = useState<OutlineEntry[]>([])

  useEffect(() => {
    if (!editor) return
    const update = () => setOutline(extractOutline(editor))
    update()
    // Document load uses setContent with emitUpdate false, so "update" never
    // fires. Transactions still do, including that load.
    const onTr = ({ transaction }: { transaction: { docChanged: boolean } }) => {
      if (transaction.docChanged) update()
    }
    editor.on('transaction', onTr)
    return () => {
      editor.off('transaction', onTr)
    }
  }, [editor])

  const jump = (pos: number) => {
    editor?.chain().focus().setTextSelection(pos + 1).scrollIntoView().run()
  }

  return (
    <DocBlock
      label="Outline"
      className="outline-block"
      onToggle={open => {
        if (open && editor) setOutline(extractOutline(editor))
      }}
    >
      {outline.length > 0 && (
        <ul className="outline">
          {outline.map((h, i) => (
            <li key={i}>
              <button type="button" className={`lvl-${h.level}`} onClick={() => jump(h.pos)}>
                {h.text || '(untitled)'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </DocBlock>
  )
}
