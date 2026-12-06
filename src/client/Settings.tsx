import { useRef } from 'react'
import { IconClose } from './icons'
import { useSettings } from './useSettings'
import { Modal } from './Modal'

const ROWS = [
  ['smallFont', 'Small font'],
  ['lowercaseMenus', 'Lowercase menus'],
  ['monoMenus', 'Monospace menus'],
  ['monoText', 'Monospace text'],
  ['hideSyncedStatus', 'Hide synced status'],
  ['hideThemeToggle', 'Hide theme toggle'],
  ['hideCreateOnHome', 'Hide create new on home'],
  ['hideIcons', 'Hide icons'],
  ['startEditorToolsCollapsed', 'Start editor tools collapsed'],
] as const

export function Settings({ onClose }: { onClose: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null)
  const { settings, update } = useSettings()

  return (
    <Modal className="settings" labelledBy="settings-heading" initialFocus={closeButton} onClose={onClose}>
      <div className="settings-body">
        <header>
          <h2 id="settings-heading">Settings</h2>
          <button ref={closeButton} className="settings-close" type="button" aria-label="Close" onClick={onClose}><IconClose /></button>
        </header>
        <ul>
          {ROWS.map(([key, label]) => (
            <li key={key}>
              <label className="settings-row">
                <span>{label}</span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={settings[key]}
                  onChange={event => update(key, event.target.checked)}
                />
                <span className="settings-switch" aria-hidden="true" />
              </label>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  )
}
