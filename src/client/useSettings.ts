import { useCallback, useEffect, useState } from 'react'
import { loadSettings, saveSettings, type Settings } from './settings'

export function useSettings() {
  const [settings, setSettings] = useState(loadSettings)

  useEffect(() => {
    saveSettings(settings)
  }, [settings])

  const update = useCallback((key: keyof Settings, value: boolean) => {
    setSettings(current => ({ ...current, [key]: value }))
  }, [])

  return { settings, update }
}
