import type { ReactNode } from 'react'

export function IconButton({
  label,
  title,
  className,
  pressed,
  expanded,
  type = 'button',
  onClick,
  children,
}: {
  label: string
  title?: string
  className?: string
  pressed?: boolean
  expanded?: boolean
  type?: 'button' | 'submit'
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <button
      type={type}
      className={className ? `icon-btn ${className}` : 'icon-btn'}
      aria-label={label}
      title={title ?? label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      onClick={onClick}
    >
      {children}
      <span className="visually-hidden">{label}</span>
    </button>
  )
}
