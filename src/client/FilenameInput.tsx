import { useEffect, useState } from 'react'
import { fileStem } from '../shared/fileDisplay'

export function FilenameInput({
  docId,
  path,
  readOnly,
  onRenamed,
}: {
  docId: string
  path: string
  readOnly?: boolean
  onRenamed: (path: string) => void
}) {
  const stem = fileStem(path)
  const [value, setValue] = useState(stem)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setValue(stem)
  }, [stem])

  const dirty = value.trim() !== stem

  const revert = () => {
    setValue(stem)
    setError('')
  }

  const commit = async () => {
    const next = value.trim()
    if (!next || next === stem) {
      revert()
      return
    }
    setSaving(true)
    const r = await fetch(`/api/docs/${docId}/file`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: next }),
    })
    const body = await r.json().catch(() => ({}))
    setSaving(false)
    if (!r.ok) {
      setError(body.error || 'rename failed')
      setValue(stem)
      return
    }
    setError('')
    if (body.path) onRenamed(body.path)
  }

  if (!path) return null
  return (
    <div className="filename-field">
      <div className="filename-row">
        <span className="filename-stem">
          <input
            className="filename-input"
            value={value}
            readOnly={readOnly || saving}
            spellCheck={false}
            aria-label="Filename"
            onChange={e => setValue(e.target.value.replace(/[/\\]/g, ''))}
            onBlur={() => {
              if (!dirty) return
              revert()
            }}
            onKeyDown={e => {
              if (e.key === 'Escape') {
                e.preventDefault()
                revert()
                ;(e.target as HTMLInputElement).blur()
              }
              if (e.key === 'Enter') {
                e.preventDefault()
                commit()
              }
            }}
          />
          <span className="filename-ext">.md</span>
        </span>
        {dirty && !readOnly && (
          <button
            type="button"
            className="filename-confirm"
            disabled={saving}
            onMouseDown={e => e.preventDefault()}
            onClick={commit}
          >
            rename
          </button>
        )}
      </div>
      {error && <p className="inline-error">{error}</p>}
    </div>
  )
}
