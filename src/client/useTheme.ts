import { useCallback, useEffect, useState } from 'react'
import { applyTheme } from './applyTheme'
import { DEFAULT_THEME, parseTheme, type Theme, type ThemeScheme } from '../shared/theme'

const loadRemote = async (): Promise<Theme> => parseTheme(JSON.stringify(await (await fetch('/api/theme')).json()))

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME)

  const apply = useCallback((t: Theme) => {
    applyTheme(t)
    setTheme(t)
  }, [])

  const refresh = useCallback(async () => {
    try {
      apply(await loadRemote())
    } catch {
      // keep last applied theme
    }
  }, [apply])

  const putScheme = useCallback(async (scheme: ThemeScheme) => {
    const current = await loadRemote()
    const r = await fetch('/api/theme', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...current, scheme }),
    })
    apply(parseTheme(JSON.stringify(await r.json())))
  }, [apply])

  useEffect(() => {
    refresh()
    const onVis = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [refresh])

  return { theme, apply, putScheme, refresh }
}
