// @vitest-environment happy-dom
import { beforeEach, expect, it } from 'vitest'
import { applySettings, loadSettings, saveSettings } from './settings'

beforeEach(() => {
  localStorage.clear()
  document.documentElement.removeAttribute('data-hide-create-on-home')
  document.documentElement.removeAttribute('data-hide-icons')
})

it('defaults the new visibility settings to off', () => {
  expect(loadSettings()).toMatchObject({ hideCreateOnHome: false, hideIcons: false })
})

it('persists and applies the visibility settings', () => {
  saveSettings({ ...loadSettings(), hideCreateOnHome: true, hideIcons: true })
  expect(loadSettings()).toMatchObject({ hideCreateOnHome: true, hideIcons: true })
  expect(document.documentElement.hasAttribute('data-hide-create-on-home')).toBe(true)
  expect(document.documentElement.hasAttribute('data-hide-icons')).toBe(true)
  applySettings({ ...loadSettings(), hideCreateOnHome: false, hideIcons: false })
  expect(document.documentElement.hasAttribute('data-hide-create-on-home')).toBe(false)
  expect(document.documentElement.hasAttribute('data-hide-icons')).toBe(false)
})
