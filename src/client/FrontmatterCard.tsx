import { useState, type ReactNode } from 'react'
import { MorphIcon } from 'morphicons/react'

const chevronRight = 'M9 6l6 6-6 6'
const chevronDown = 'M6 9l6 6 6-6'

export function DocBlock({
  label,
  className,
  children,
  onToggle,
}: {
  label: string
  className?: string
  children?: ReactNode
  onToggle?: (open: boolean) => void
}) {
  const [open, setOpen] = useState(true)
  const bind = (node: HTMLDetailsElement | null) => {
    if (node && node.dataset.ready !== '1') {
      node.open = true
      node.dataset.ready = '1'
    }
  }
  return (
    <details
      className={className ? `doc-block ${className}` : 'doc-block'}
      ref={bind}
      onMouseDown={e => {
        const summary = e.currentTarget.querySelector('summary')
        if (summary?.contains(e.target as Node)) return
        const ta = e.currentTarget.querySelector('textarea')
        if (!ta || ta.readOnly || e.target === ta) return
        if ((e.target as HTMLElement).closest('button, a, input, select, textarea')) return
        e.preventDefault()
        ta.focus()
      }}
      onToggle={e => {
        const next = e.currentTarget.open
        setOpen(next)
        onToggle?.(next)
      }}
    >
      <summary>
        <span className="doc-block-label">
          <MorphIcon className="icon" icon={open ? chevronDown : chevronRight} color="currentColor" strokeWidth={1.75} />
          {label}
        </span>
      </summary>
      <div className="doc-block-body">{children}</div>
    </details>
  )
}

export function FrontmatterCard({
  frontmatter,
  onChange,
  readOnly,
}: {
  frontmatter: string | null
  onChange: (fm: string | null) => void
  readOnly?: boolean
}) {
  return (
    <DocBlock label="Frontmatter" className="frontmatter-card">
      <textarea
        value={frontmatter ?? ''}
        readOnly={readOnly}
        rows={Math.min(12, Math.max(2, (frontmatter ?? '').split('\n').length + 1))}
        onMouseDown={e => e.stopPropagation()}
        onChange={e => onChange(e.target.value.trim() ? e.target.value : null)}
        spellCheck={false}
      />
    </DocBlock>
  )
}
