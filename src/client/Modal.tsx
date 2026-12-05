import { useEffect, useRef, type ReactNode, type RefObject } from 'react'

export function Modal({ className, labelledBy, initialFocus, onClose, onEscape, children }: {
  className: string
  labelledBy: string
  initialFocus: RefObject<HTMLElement>
  onClose: () => void
  onEscape?: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    dialog.current?.showModal()
    initialFocus.current?.focus()
  }, [initialFocus])

  return (
    <dialog
      ref={dialog}
      className={className}
      aria-labelledby={labelledBy}
      onCancel={event => {
        event.preventDefault()
        ;(onEscape ?? onClose)()
      }}
      onClick={event => {
        if (event.target === event.currentTarget) onClose()
      }}
      onKeyDown={event => {
        if (event.key !== 'Tab') return
        const controls = event.currentTarget.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
        )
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
      {children}
    </dialog>
  )
}
