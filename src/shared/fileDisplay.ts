export function fileStem(abs: string): string {
  const base = abs.replace(/\\/g, '/').split('/').pop() ?? abs
  return base.toLowerCase().endsWith('.md') ? base.slice(0, -3) : base
}
