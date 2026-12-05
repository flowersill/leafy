import { useEffect, useId, useRef } from 'react'

export function ConfirmAction({ title, message, confirmLabel, onCancel, onConfirm }: {
  title: string
  message: string
  confirmLabel: string
  onCancel: () => void
  onConfirm: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const heading = useId()
  const description = useId()

  useEffect(() => {
    dialog.current?.showModal()
    cancel.current?.focus()
  }, [])

  return (
    <dialog ref={dialog} className="confirm-action" aria-labelledby={heading} aria-describedby={description}
      onCancel={event => { event.preventDefault(); onCancel() }}
      onClick={event => { if (event.target === event.currentTarget) onCancel() }}>
      <h2 id={heading}>{title}</h2>
      <p id={description}>{message}</p>
      <div className="confirm-action-buttons">
        <button ref={cancel} type="button" onClick={onCancel}>Cancel</button>
        <button type="button" onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </dialog>
  )
}
