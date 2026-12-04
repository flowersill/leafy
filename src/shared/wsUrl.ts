export function wsUrl(protocol: string, host: string, docId: string): string {
  const scheme = protocol === 'https:' ? 'wss' : 'ws'
  return `${scheme}://${host}/ws/${docId}`
}
