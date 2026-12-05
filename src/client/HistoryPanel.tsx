import { useEffect, useState } from 'react'
import { DocBlock } from './FrontmatterCard'
import { ConfirmAction } from './ConfirmAction'

interface SnapshotEntry {
  file: string
  mtimeMs: number
  source: 'you' | 'external'
}

export function HistoryPanel({ docId }: { docId: string }) {
  const [list, setList] = useState<SnapshotEntry[]>([])
  const [selected, setSelected] = useState<SnapshotEntry | null>(null)
  const [preview, setPreview] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    fetch(`/api/docs/${docId}/history`)
      .then(r => r.json())
      .then(setList)
      .catch(() => {})
  }, [docId])

  const pick = async (e: SnapshotEntry) => {
    setSelected(e)
    const r = await fetch(`/api/docs/${docId}/history/${e.file}`)
    setPreview((await r.json()).text)
  }

  const restore = async () => {
    if (!selected) return
    await fetch(`/api/docs/${docId}/restore`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ file: selected.file }),
    })
  }

  return (
    <DocBlock label="History" className="history-block">
      <div className="history-body">
        {list.length === 0 && <p className="rail-empty">No snapshots yet. They appear as you and the agent edit.</p>}
        <ul className="history-list">
          {(showAll ? list : list.slice(0, 10)).map(e => (
            <li key={e.file}>
              <button
                type="button"
                className={selected?.file === e.file ? 'is-selected' : ''}
                onClick={() => pick(e)}
              >
                {new Date(e.mtimeMs).toLocaleString()}
              </button>
              <span className="snap-source">Before {e.source === 'you' ? 'your edit' : 'external change'}</span>
            </li>
          ))}
        </ul>
        {list.length > 10 && (
          <button type="button" className="row-action-text" onClick={() => setShowAll(value => !value)}>
            {showAll ? 'Show recent' : `Show all ${list.length}`}
          </button>
        )}
        {selected && (
          <>
            <pre>{preview}</pre>
            <button type="button" className="row-action-text" onClick={() => setConfirming(true)}>
              Restore this version
            </button>
          </>
        )}
      </div>
      {confirming && <ConfirmAction
        title="Restore this version?"
        message="The document will be replaced with the selected history version."
        confirmLabel="Restore version"
        onCancel={() => setConfirming(false)}
        onConfirm={() => { setConfirming(false); void restore() }}
      />}
    </DocBlock>
  )
}
