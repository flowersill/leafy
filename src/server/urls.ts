import os from 'node:os'
export { wsUrl } from '../shared/wsUrl'

export function publicUrls(port: number, path: string): string[] {
  const p = path.startsWith('/') ? path : `/${path}`
  return [`http://127.0.0.1:${port}${p}`, `http://${os.hostname()}:${port}${p}`]
}
