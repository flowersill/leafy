import type { SyncStatus } from './useSync'

const LABELS: Record<SyncStatus, string> = {
  connecting: 'Connecting',
  synced: 'Synced',
  saving: 'Saving',
  offline: 'Offline, retrying',
  'file-missing': 'File missing on disk',
  conflict: 'Merge conflict, check history',
}

export function StatusPill({ status }: { status: SyncStatus }) {
  return (
    <span className={`status-pill status-${status}`} title={LABELS[status]}>
      {LABELS[status]}
    </span>
  )
}
