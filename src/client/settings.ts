export type Settings = {
  smallFont: boolean
  lowercaseMenus: boolean
  monoMenus: boolean
  monoText: boolean
  hideSyncedStatus: boolean
  hideThemeToggle: boolean
  startEditorToolsCollapsed: boolean
}

const DEFAULT_SETTINGS: Settings = {
  smallFont: false,
  lowercaseMenus: true,
  monoMenus: false,
  monoText: false,
  hideSyncedStatus: false,
  hideThemeToggle: false,
  startEditorToolsCollapsed: false,
}

const SETTINGS_KEY = 'leafy.settings'

const boolean = (value: unknown) => value === true

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') as Record<string, unknown>
    return {
      smallFont: boolean(raw.smallFont),
      lowercaseMenus: typeof raw.lowercaseMenus === 'boolean' ? raw.lowercaseMenus : DEFAULT_SETTINGS.lowercaseMenus,
      monoMenus: boolean(raw.monoMenus),
      monoText: boolean(raw.monoText),
      hideSyncedStatus: boolean(raw.hideSyncedStatus),
      hideThemeToggle: boolean(raw.hideThemeToggle),
      startEditorToolsCollapsed: boolean(raw.startEditorToolsCollapsed),
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function applySettings(settings: Settings) {
  const el = document.documentElement
  el.toggleAttribute('data-small-font', settings.smallFont)
  el.toggleAttribute('data-lowercase-menus', settings.lowercaseMenus)
  el.toggleAttribute('data-mono-menus', settings.monoMenus)
  el.toggleAttribute('data-mono-text', settings.monoText)
  el.toggleAttribute('data-hide-synced-status', settings.hideSyncedStatus)
  el.toggleAttribute('data-hide-theme-toggle', settings.hideThemeToggle)
}

export function saveSettings(settings: Settings) {
  applySettings(settings)
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // A blocked storage store should not stop the setting from applying.
  }
}
