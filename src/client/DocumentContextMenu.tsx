import type { ReactElement } from 'react'
import { ContextMenu } from '@base-ui/react/context-menu'
import { IconArchive, IconTrash } from './icons'

export function DocumentContextMenu({ children, onArchive, onDelete }: {
  children: ReactElement
  onArchive: () => void
  onDelete: () => void
}) {
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger render={children} />
      <ContextMenu.Portal>
        <ContextMenu.Positioner className="document-context-positioner">
          <ContextMenu.Popup className="document-context-menu">
            <ContextMenu.Item onClick={onArchive}><IconArchive /><span>Archive</span></ContextMenu.Item>
            <ContextMenu.Item onClick={onDelete}><IconTrash /><span>Delete</span></ContextMenu.Item>
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  )
}
