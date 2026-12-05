import { useEffect, useRef, useState } from 'react'
import { MorphIcon, type IconInput } from 'morphicons/react'
import { House, Leaf } from 'lucide'
import { CommandMenu, type CommandItem } from './CommandMenu'
import { IconButton } from './IconButton'
import { ManageFolders } from './ManageFolders'
import { Settings } from './Settings'
import { IconFolder, IconSettings, closeIcon, menuIcon, moonIcon, sunIcon } from './icons'

function useMenuOpen() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(v => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return [open, setOpen] as const
}

function useResolvedDark() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')
  useEffect(() => {
    const el = document.documentElement
    const sync = () => setDark(el.dataset.theme === 'dark')
    sync()
    const obs = new MutationObserver(sync)
    obs.observe(el, { attributes: true, attributeFilter: ['data-theme'] })
    return () => obs.disconnect()
  }, [])
  return dark
}

export function ToggleIcon({ icon, strokeWidth = 1.75 }: { icon: IconInput; strokeWidth?: number }) {
  return <MorphIcon className="icon" icon={icon} color="currentColor" strokeWidth={strokeWidth} />
}

export function Chrome({
  items,
  onToggleAppearance,
  onFoldersChange,
  showHome = false,
}: {
  items: CommandItem[]
  onToggleAppearance: () => void
  onFoldersChange?: () => void
  showHome?: boolean
}) {
  const [open, setOpen] = useMenuOpen()
  const [managingFolders, setManagingFolders] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const header = useRef<HTMLElement>(null)
  const dark = useResolvedDark()
  const [homeHovered, setHomeHovered] = useState(false)
  const [homeFocused, setHomeFocused] = useState(false)
  const folderItem: CommandItem = {
    id: 'folders',
    group: 'nav',
    label: 'Manage folders',
    icon: <IconFolder />,
    run: () => setManagingFolders(true),
  }
  const settingsItem: CommandItem = {
    id: 'settings',
    group: 'nav',
    label: 'Settings',
    icon: <IconSettings />,
    run: () => setShowSettings(true),
  }
  const lastNav = items.reduce((end, item, index) => (item.group === 'nav' ? index + 1 : end), 0)
  const menuItems = [...items.slice(0, lastNav), folderItem, settingsItem, ...items.slice(lastNav)]
  return (
    <>
      <div className="chrome-bar chrome-bar-top" aria-hidden="true" />
      <div className="chrome-bar chrome-bar-bottom" aria-hidden="true" />
      {showHome && (
        <a
          href="/"
          className="icon-btn home-link"
          aria-label="Home"
          title="Home"
          onMouseEnter={() => setHomeHovered(true)}
          onMouseLeave={() => setHomeHovered(false)}
          onFocus={() => setHomeFocused(true)}
          onBlur={() => setHomeFocused(false)}
        >
          <MorphIcon className="icon" icon={homeHovered || homeFocused ? House : Leaf} color="currentColor" strokeWidth={1.75} reducedMotion="user" />
        </a>
      )}
      <header className="doc-header" ref={header}>
        <IconButton label="Menu" className={`menu-toggle${open ? ' is-active' : ''}`} expanded={open} onClick={() => setOpen(v => !v)}>
          <ToggleIcon icon={open ? closeIcon : menuIcon} />
        </IconButton>
        <CommandMenu open={open && !managingFolders && !showSettings} onClose={() => setOpen(false)} items={menuItems} />
      </header>
      {managingFolders && <ManageFolders onChange={onFoldersChange} onClose={() => {
        setManagingFolders(false)
        setOpen(false)
        requestAnimationFrame(() => header.current?.querySelector<HTMLButtonElement>('.menu-toggle')?.focus())
      }} />}
      {showSettings && <Settings onClose={() => {
        setShowSettings(false)
        setOpen(false)
        requestAnimationFrame(() => header.current?.querySelector<HTMLButtonElement>('.menu-toggle')?.focus())
      }} />}
      <IconButton label="Switch appearance" className="theme-toggle" onClick={onToggleAppearance}>
        <ToggleIcon icon={dark ? moonIcon : sunIcon} strokeWidth={2} />
      </IconButton>
    </>
  )
}
