import { splitFrontmatter } from './frontmatter'

const uniq = (tags: string[]) => {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of tags) {
    const t = raw.trim()
    if (!t) continue
    const key = t.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(t)
  }
  return out
}

const splitTagList = (raw: string): string[] => {
  const out: string[] = []
  let cur = ''
  let q: '"' | "'" | null = null
  for (const ch of raw) {
    if (q) {
      if (ch === q) q = null
      else cur += ch
    } else if (ch === '"' || ch === "'") {
      q = ch
    } else if (ch === ',') {
      out.push(cur)
      cur = ''
    } else {
      cur += ch
    }
  }
  out.push(cur)
  return uniq(out)
}

const TAGS_BLOCK = /^tags:(?:[ \t]*\[[^\]]*\]|[ \t]+[^\n]+|(?:[ \t]*\r?\n(?:[ \t]+-[ \t]*.+(?:\r?\n|$))+))?/m

export function parseTags(frontmatter: string | null): string[] {
  if (!frontmatter) return []
  const flow = frontmatter.match(/^tags:[ \t]*\[([^\]]*)\]/m)
  if (flow) return splitTagList(flow[1])
  const block = frontmatter.match(/^tags:[ \t]*\r?\n((?:[ \t]+-[ \t]*.+(?:\r?\n|$))+)/m)
  if (block) {
    return uniq(
      block[1]
        .split(/\r?\n/)
        .map(line => line.replace(/^[ \t]+-[ \t]*/, '').replace(/^["']|["']$/g, '').trim())
        .filter(Boolean),
    )
  }
  const inline = frontmatter.match(/^tags:[ \t]+(.+)$/m)
  if (inline && !inline[1].startsWith('-')) return splitTagList(inline[1])
  return []
}

export function setTags(frontmatter: string | null, tags: string[]): string {
  const next = uniq(tags)
  const line = next.length ? `tags: [${next.join(', ')}]` : ''
  const fm = frontmatter ?? ''
  if (TAGS_BLOCK.test(fm)) {
    const replaced = fm.replace(TAGS_BLOCK, line).replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, m => (line ? m : ''))
    return replaced.replace(/\n+$/, '\n').replace(/^\n+/, '')
  }
  if (!fm.trim()) return line
  if (!line) return fm
  return `${fm.replace(/\s+$/, '')}\n${line}`
}

export function tagsFromMarkdown(text: string): string[] {
  return parseTags(splitFrontmatter(text).frontmatter)
}

export function countTags<T extends { tags?: string[] }>(items: T[]): { name: string; count: number }[] {
  const map = new Map<string, number>()
  for (const item of items) {
    for (const tag of item.tags ?? []) {
      map.set(tag, (map.get(tag) ?? 0) + 1)
    }
  }
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], undefined, { sensitivity: 'base' }))
    .map(([name, count]) => ({ name, count }))
}
