import { useEffect, useRef } from 'react'
import { IconClose } from './icons'
import { useSettings } from './useSettings'

const ROWS = [
  ['smallFont', 'Small font'],
  ['lowercaseMenus', 'Lowercase menus'],
  ['monoMenus', 'Monospace menus'],
  ['monoText', 'Monospace text'],
] as const

export function Settings({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const { settings, update } = useSettings()

  useEffect(() => {
    dialog.current?.showModal()
    closeButton.current?.focus()
  }, [])

  return (
    <dialog
      ref={dialog}
      className="settings"
      role="dialog"
      aria-labelledby="settings-heading"
      aria-modal="true"
      onCancel={event => {
        event.preventDefault()
        onClose()
      }}
      onClick={event => {
        if (event.target === event.currentTarget) onClose()
      }}
      onKeyDown={event => {
        if (event.key !== 'Tab') return
        const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)')
        const first = controls[0]
        const last = controls[controls.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last?.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first?.focus()
        }
      }}
    >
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
    </dialog>
  )
}
