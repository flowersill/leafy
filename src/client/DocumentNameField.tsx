import { forwardRef, type KeyboardEvent } from 'react'

export const DOCUMENT_PLACEHOLDER = 'create-new-doc'

export function documentFileName(stem: string) {
  const n = stem.trim().replace(/\.md$/i, '')
  return n ? `${n}.md` : ''
}

type Props = {
  value: string
  onChange: (value: string) => void
  ariaLabel: string
  placeholder?: string
  fill?: boolean
  onBlur?: () => void
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void
}

export const DocumentNameField = forwardRef<HTMLInputElement, Props>(function DocumentNameField(
  { value, onChange, ariaLabel, placeholder = DOCUMENT_PLACEHOLDER, fill, onBlur, onKeyDown },
  ref,
) {
  return (
    <span className={`document-name${fill ? ' is-fill' : ''}`}>
      <input
        ref={ref}
        value={value}
        placeholder={placeholder}
        aria-label={ariaLabel}
        spellCheck={false}
        size={fill ? 1 : Math.max(value.length, placeholder.length, 1)}
        onChange={e => onChange(e.target.value.replace(/\.md$/i, ''))}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
      />
      <button
        type="submit"
        className="document-name-ext"
        tabIndex={-1}
        aria-label="Create"
        onMouseDown={e => e.preventDefault()}
      >
        .md
      </button>
    </span>
  )
})
