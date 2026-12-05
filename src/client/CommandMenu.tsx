import { useEffect, useRef, useState, type ReactNode } from 'react'
import { DocumentNameField, documentFileName } from './DocumentNameField'
import { prefersReducedMotion } from './motion'

export type CommandItem = {
  id: string
  label: string
  run: (value?: string) => void
  icon?: ReactNode
  trailing?: ReactNode
  active?: boolean
  prompt?: string
  group?: string
  stayOpen?: boolean
}

export function CommandMenu({
  open,
  onClose,
  items,
}: {
  open: boolean
  onClose: () => void
  items: CommandItem[]
}) {
  const [promptId, setPromptId] = useState<string | null>(null)
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const [present, setPresent] = useState(open)
  const [phase, setPhase] = useState<'in' | 'out' | 'idle'>(open ? 'in' : 'idle')

  useEffect(() => {
    const reduce = prefersReducedMotion()
    if (open) {
      setPresent(true)
      setPhase(reduce ? 'idle' : 'in')
      return
    }
    setPromptId(null)
    setValue('')
    if (!present) return
    if (reduce) {
      setPresent(false)
      setPhase('idle')
      return
    }
    setPhase('out')
  }, [open])

  useEffect(() => {
    if (promptId) inputRef.current?.focus()
  }, [promptId])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const activate = (item: CommandItem) => {
    if (item.prompt) {
      setPromptId(item.id)
      return
    }
    item.run()
    if (!item.stayOpen) onClose()
  }

  if (!present) return null
  const groups: { name: string; items: CommandItem[] }[] = []
  for (const item of items) {
    const name = item.group ?? ''
    const last = groups[groups.length - 1]
    if (!last || last.name !== name) groups.push({ name, items: [item] })
    else last.items.push(item)
  }
  return (
    <>
      <div className="command-menu-backdrop" onMouseDown={onClose} />
      <div
        className={`command-menu${phase === 'in' ? ' is-opening' : phase === 'out' ? ' is-closing' : ''}`}
        onAnimationEnd={e => {
          if (e.target !== e.currentTarget) return
          if (phase === 'out') {
            setPresent(false)
            setPhase('idle')
            return
          }
          if (phase === 'in') setPhase('idle')
        }}
      >
        {groups.map(group => (
          <div key={group.name || 'items'} className="command-menu-group">
            {group.name && group.name.toLowerCase() !== 'nav' && <div className="command-menu-label">{group.name.charAt(0).toUpperCase() + group.name.slice(1)}</div>}
            {group.items.map(item => (
              <div key={item.id}>
                <button
                  type="button"
                  className={item.active ? 'is-active' : undefined}
                  onClick={() => activate(item)}
                  onPointerDown={e => {
                    e.stopPropagation()
                    if (!item.prompt) e.preventDefault()
                  }}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.trailing}
                </button>
                {promptId === item.id && item.prompt && (
                  <form
                    className="command-menu-prompt"
                    onSubmit={e => {
                      e.preventDefault()
                      const named = item.prompt?.endsWith('.md')
                      const name = named ? documentFileName(value) : value.trim()
                      if (!name) return
                      onClose()
                      item.run(name)
                    }}
                  >
                    {item.prompt.endsWith('.md') ? (
                      <DocumentNameField
                        ref={inputRef}
                        fill
                        value={value}
                        onChange={setValue}
                        ariaLabel={item.prompt}
                        placeholder={item.prompt.slice(0, -3)}
                      />
                    ) : (
                    <input
                      ref={inputRef}
                      value={value}
                      onChange={e => setValue(e.target.value)}
                      placeholder={item.prompt}
                      aria-label={item.prompt}
                    />
                    )}
                    <button type="submit" aria-label="Create">+</button>
                  </form>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}
