import type { CommandItem } from './CommandMenu'
import { createDocumentByName } from './documentActions'
import { IconPlus } from './icons'

export function createDocumentCommand(onError: (message: string) => void): CommandItem {
  return {
    id: 'new',
    group: 'nav',
    label: 'Create new doc',
    icon: <IconPlus />,
    prompt: 'create-new-doc.md',
    run: name => {
      if (name) createDocumentByName(name).catch(error => onError(error.message))
    },
  }
}
