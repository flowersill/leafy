import { DocBlock } from './DocBlock'

export function FrontmatterCard({
  frontmatter,
  onChange,
  readOnly,
}: {
  frontmatter: string | null
  onChange: (fm: string | null) => void
  readOnly?: boolean
}) {
  return (
    <DocBlock label="Frontmatter" className="frontmatter-card">
      <textarea
        value={frontmatter ?? ''}
        readOnly={readOnly}
        rows={Math.min(12, Math.max(2, (frontmatter ?? '').split('\n').length + 1))}
        onMouseDown={e => e.stopPropagation()}
        onChange={e => onChange(e.target.value.trim() ? e.target.value : null)}
        spellCheck={false}
      />
    </DocBlock>
  )
}
