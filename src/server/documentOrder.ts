export function applyOrder<T extends { name: string; mtime: number; folder?: string }>(rows: T[], order: string[]): T[] {
  const stem = (name: string) => name.replace(/\.md$/i, '')
  const wanted = order.map(stem)
  const known = new Set(wanted)
  const unknown = rows.filter(r => !known.has(stem(r.name))).sort((a, b) => b.mtime - a.mtime)
  const seen = new Set<T>()
  const ordered: T[] = []
  for (const s of wanted) {
    for (const row of rows) {
      if (seen.has(row) || stem(row.name) !== s) continue
      seen.add(row)
      ordered.push(row)
    }
  }
  return [...unknown, ...ordered]
}
