const key = (folder: string) => `leafy.collapsedFolder.${folder}`

export function isFolderCollapsed(folder: string): boolean {
  try {
    return localStorage.getItem(key(folder)) === 'on'
  } catch {
    return false
  }
}

export function saveFolderCollapsed(folder: string, collapsed: boolean) {
  try {
    if (collapsed) localStorage.setItem(key(folder), 'on')
    else localStorage.removeItem(key(folder))
  } catch {
    // The library can still toggle folders when storage is unavailable.
  }
}
