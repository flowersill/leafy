import type { ReactNode } from 'react'

export function IconButton({
  label,
  className,
  pressed,
  expanded,
  onClick,
  children,
}: {
  label: string
  className?: string
  pressed?: boolean
  expanded?: boolean
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className={className ? `icon-btn ${className}` : 'icon-btn'}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
