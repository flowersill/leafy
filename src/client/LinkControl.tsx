import { useState } from 'react'
import { Popover } from '@base-ui/react/popover'
import type { Editor } from '@tiptap/core'
import { Link2, Link2Off } from 'lucide-react'

export function LinkControl({ editor }: { editor: Editor }) {
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState('')
  const [hasLink, setHasLink] = useState(false)
  const [error, setError] = useState(false)

  const onOpenChange = (next: boolean) => {
    if (next) {
      setUrl(editor.getAttributes('link').href || '')
      setHasLink(editor.isActive('link'))
      setError(false)
    }
    setOpen(next)
  }
  const save = () => {
    const chain = editor.chain().focus().extendMarkRange('link')
    const ok = url.trim() ? chain.setLink({ href: url.trim() }).run() : chain.unsetLink().run()
    if (!ok) { setError(true); return }
    setOpen(false)
  }
  const remove = () => {
    editor.chain().focus().extendMarkRange('link').unsetLink().run()
    setOpen(false)
  }

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger type="button" className="rte-control-button" aria-label="Link" title="Link"
        onMouseDown={e => e.preventDefault()}>
        <Link2 className="rte-editor-icon" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={4} style={{ zIndex: 50 }}>
          <Popover.Popup data-slot="popover-content">
            <form className="rte-link-editor" onSubmit={e => { e.preventDefault(); save() }}>
              <input autoFocus className="rte-link-editor-input" type="text" aria-label="Enter URL"
                placeholder="https://example.com" value={url}
                onChange={e => { setUrl(e.target.value); setError(false) }} />
              <button type="submit" data-slot="button" className="rte-link-editor-save">Save</button>
              <button type="button" data-slot="button" className="rte-link-editor-remove"
                aria-label="Remove link" title="Remove link" disabled={!hasLink} onClick={remove}>
                <Link2Off className="rte-editor-icon" />
              </button>
              {error && <span role="alert">Invalid link</span>}
            </form>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
