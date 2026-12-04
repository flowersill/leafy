import type { ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide'
import { MorphIcon, type IconNode } from 'morphicons/react'

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  strokeWidth: 1.75,
}

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">
      {children}
    </svg>
  )
}

export const IconMenu = () => (
  <Svg>
    <path d="M4 7h16M4 12h16M4 17h16" {...stroke} />
  </Svg>
)

export const IconArchive = () => (
  <Svg>
    <path d="M3 7h18v3H3zM5 10v9h14v-9M9 14h6" {...stroke} />
  </Svg>
)

export const IconTrash = () => (
  <Svg>
    <path d="M4 7h16M9 7V5h6v2M6 7l1 12h10l1-12" {...stroke} />
  </Svg>
)

export const IconHome = () => (
  <Svg>
    <path d="M4 11l8-7 8 7M6 10.5V20h12v-9.5" {...stroke} />
  </Svg>
)

export const IconFolder = () => (
  <Svg>
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" {...stroke} />
  </Svg>
)

export const IconRename = () => (
  <Svg>
    <path d="M4 20l4-.8L19 8.2a2.1 2.1 0 0 0-3-3L5 16.2zM14.5 6.7l3 3" {...stroke} />
  </Svg>
)

export const IconPlus = () => (
  <Svg>
    <path d="M12 5v14M5 12h14" {...stroke} />
  </Svg>
)

export const IconClose = () => (
  <Svg>
    <path d="M6 6l12 12M18 6L6 18" {...stroke} />
  </Svg>
)

export const IconList = () => (
  <Svg>
    <circle cx="5" cy="7" r="1.1" fill="currentColor" />
    <circle cx="5" cy="12" r="1.1" fill="currentColor" />
    <circle cx="5" cy="17" r="1.1" fill="currentColor" />
    <path d="M9 7h11M9 12h11M9 17h11" {...stroke} />
  </Svg>
)

export const IconHistory = () => (
  <Svg>
    <path d="M12 7v5l3 2M4.5 12a7.5 7.5 0 101.8-4.8M4.5 4.5v4h4" {...stroke} />
  </Svg>
)

export const IconFrontmatter = () => (
  <Svg>
    <path d="M8 6L3 12l5 6M16 6l5 6-5 6" {...stroke} />
  </Svg>
)

export const IconSettings = () => (
  <Svg>
    <path d="M4 7h7M17 7h3M4 12h3M11 12h9M4 17h9M17 17h3" {...stroke} />
    <circle cx="13" cy="7" r="2" {...stroke} />
    <circle cx="8" cy="12" r="2" {...stroke} />
    <circle cx="14" cy="17" r="2" {...stroke} />
  </Svg>
)

export function IconVisibility({ open }: { open: boolean }) {
  return <MorphIcon className="icon icon-end" icon={open ? Eye : EyeOff} color="currentColor" strokeWidth={1.75} />
}

export const IconComment = () => (
  <Svg>
    <path d="M5 6h14a2 2 0 012 2v7a2 2 0 01-2 2H9l-4 3v-3H5a2 2 0 01-2-2V8a2 2 0 012-2z" {...stroke} />
  </Svg>
)

export const IconRestore = () => (
  <Svg>
    <path d="M8 11l-4 4 4 4M4 15h11a5 5 0 000-10H8" {...stroke} />
  </Svg>
)

export const IconLock = () => (
  <Svg>
    <rect x="6" y="11" width="12" height="10" rx="1.5" {...stroke} />
    <path d="M8 11V8a4 4 0 018 0v3" {...stroke} />
  </Svg>
)

export const menuIcon = 'M4 7h16M4 12h16M4 17h16'
export const closeIcon = 'M6 6l12 12M18 6L6 18'

export const lockIcon: IconNode = [
  ['rect', { x: 6, y: 11, width: 12, height: 10, rx: 1.5 }],
  ['path', { d: 'M8 11V8a4 4 0 018 0v3' }],
]

export const unlockIcon: IconNode = [
  ['rect', { x: 6, y: 11, width: 12, height: 10, rx: 1.5 }],
  ['path', { d: 'M8 11V7a4 4 0 017.2-3.2' }],
]

export const sunIcon: IconNode = [
  ['circle', { cx: 12, cy: 12, r: 4 }],
  ['path', { d: 'M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8' }],
]

export const moonIcon: IconNode = [
  ['path', { d: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 7 7 0 1 0 20 14.5z' }],
]
