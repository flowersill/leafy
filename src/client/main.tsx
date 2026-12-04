import { createRoot } from 'react-dom/client'
import { App, Landing } from './App'
import { applyTheme } from './applyTheme'
import { applySettings, loadSettings } from './settings'
import { parseTheme } from '../shared/theme'
import '@rtecn/editor/style.css'
import './styles.css'
import './extensions/ui/style.css'
import './extensions/table/style.css'

applySettings(loadSettings())

fetch('/api/theme')
  .then(r => r.json())
  .then(j => applyTheme(parseTheme(JSON.stringify(j))))
  .catch(() => {})

const docId = location.pathname.startsWith('/doc/') ? location.pathname.split('/doc/')[1] : null

createRoot(document.getElementById('root')!).render(docId ? <App docId={docId} /> : <Landing />)
