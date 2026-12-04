export type Settings = {
  smallFont: boolean
  lowercaseMenus: boolean
  monoMenus: boolean
  monoText: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  smallFont: false,
  lowercaseMenus: true,
  monoMenus: false,
  monoText: false,
}

export const SETTINGS_KEY = 'leafy.settings'

const boolean = (value: unknown) => value === true

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') as Record<string, unknown>
    return {
      smallFont: boolean(raw.smallFont),
      lowercaseMenus: typeof raw.lowercaseMenus === 'boolean' ? raw.lowercaseMenus : DEFAULT_SETTINGS.lowercaseMenus,
      monoMenus: boolean(raw.monoMenus),
      monoText: boolean(raw.monoText),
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
}

export function saveSettings(settings: Settings) {
  applySettings(settings)
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // A blocked storage store should not stop the setting from applying.
  }
}
