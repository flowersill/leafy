import { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'

type Kind = 'documents' | 'folders'

function pickUp(row: HTMLElement, handle: HTMLElement) {
  const rows = Array.from(row.parentElement!.querySelectorAll<HTMLElement>(':scope > [data-reorder-id]'))
  const kind: Kind = row.hasAttribute('data-folder-drop') ? 'folders' : 'documents'
  const from = rows.indexOf(row)
  // Sections can be empty, collapsed, or as tall as their entire document list.
  // Measure before applying transforms and include the last row's trailing gap.
  const tops = rows.map(item => item.offsetTop)
  const last = rows[rows.length - 1]
  tops.push(last.offsetTop + last.offsetHeight + parseFloat(getComputedStyle(last).marginBottom))
  return { row, handle, rows, kind, from, to: from, tops, height: tops[from + 1] - tops[from] }
}

type Reorder = ReturnType<typeof pickUp>

function placeRows({ rows, from, to, tops, height }: Reorder, animate: boolean) {
  const destination = to > from ? tops[to + 1] - height : tops[to]
  rows.forEach((item, i) => {
    const shift = i === from ? destination - tops[from]
      : i > from && i <= to ? -height : i < from && i >= to ? height : 0
    if (!animate) item.style.transition = 'none'
    item.style.transitionDelay = '0ms'
    item.style.transform = `translateY(${shift}px)`
  })
}

// Adapted from microinteractions.dev/drag-reorder. The list stays in React's
// order during a gesture; transforms provide the preview until it settles.
export function useLibraryReorder(
  onReorder: (kind: Kind, from: string, to: string) => void,
  onMoveFolder: (path: string, folder: string) => void,
  onFolderDrag: (fromFolder: boolean) => void,
) {
  const callback = useRef(onReorder)
  callback.current = onReorder
  const moveFolder = useRef(onMoveFolder)
  moveFolder.current = onMoveFolder
  const folderDrag = useRef(onFolderDrag)
  folderDrag.current = onFolderDrag
  const status = useRef<HTMLDivElement>(null)

  useEffect(() => {
    type Drag = Reorder & {
      pointer: number; x: number; y: number; started: boolean
      folderTarget?: HTMLElement | null
    }
    let drag: Drag | null = null
    let keyboard: Reorder | null = null
    let timer = 0
    let suppressClick = false
    const controller = new AbortController()
    const { signal } = controller
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const busy = new WeakMap<HTMLElement, number>()
    const announce = (text: string) => { if (status.current) status.current.textContent = text }
    const label = (row: HTMLElement) => row.dataset.reorderLabel || 'File'
    const reset = (rows: HTMLElement[]) => rows.forEach(row => {
      row.style.transform = ''
      row.style.removeProperty('--reorder-drag')
      row.style.transitionDelay = ''
      row.style.transition = ''
      row.removeAttribute('data-reordering')
      row.removeAttribute('data-settling')
    })
    const commit = ({ kind, row, rows, from, to }: Reorder, cancel: boolean) => {
      // Move the React nodes and clear preview transforms in one frame so the
      // previous offsets never animate a second time from the new positions.
      const list = row.parentElement
      if (list) list.dataset.reorderInstant = ''
      if (!cancel && from !== to) flushSync(() => callback.current(kind, row.dataset.reorderId!, rows[to].dataset.reorderId!))
      reset(rows)
      if (list) {
        void list.offsetWidth
        delete list.dataset.reorderInstant
      }
      announce(cancel ? `Cancelled moving ${label(row)}.` : `Dropped ${label(row)} at position ${to + 1} of ${rows.length}.`)
    }
    const move = (d: Drag) => {
      const now = performance.now()
      // Keep folder headers in place as targets; closing a tall section's gap
      // would pull all the following folders out from under the pointer.
      const closeGap = d.kind === 'documents' ? d.height : 0
      d.rows.forEach((row, i) => {
        if (row === d.row) return
        const closed = i > d.from ? i - 1 : i
        const before = closed < d.to
        const distance = before ? d.to - 1 - closed : closed - d.to
        const lean = reduced.matches ? (distance === 0 ? 8 : 0) : 8 * 0.7 ** distance
        const transform = `translateY(${Math.round(((closed - i) * closeGap + (before ? -lean : lean)) * 100) / 100}px)`
        if (row.style.transform === transform) return
        const delay = !reduced.matches && (busy.get(row) || 0) <= now ? Math.round(24 * (1 - 0.7 ** distance) / 0.3) : 0
        row.style.transitionDelay = `${delay}ms`
        row.style.transform = transform
        busy.set(row, now + delay + 250)
      })
      const list = d.row.parentElement
      if (list) {
        const first = !list.hasAttribute('data-reordering')
        if (first) list.dataset.reorderPositioning = ''
        const line = d.to > d.from ? d.tops[d.to + 1] - closeGap : d.tops[d.to]
        list.style.setProperty('--reorder-line', `${line - 2}px`)
        if (first) {
          void list.offsetWidth
          delete list.dataset.reorderPositioning
        }
        list.dataset.reordering = ''
      }
    }
    const finish = (cancel: boolean) => {
      if (!drag) return
      const d = drag
      drag = null
      if (!d.started) return
      suppressClick = true
      window.setTimeout(() => { suppressClick = false }, 0)
      const target = d.folderTarget
      target?.removeAttribute('data-pointer-drop')
      if (d.kind === 'documents') folderDrag.current(false)
      if (!cancel && target) {
        d.row.parentElement?.removeAttribute('data-reordering')
        reset(d.rows)
        moveFolder.current(d.row.dataset.reorderId!, target.dataset.folderDrop || '')
        return
      }
      if (cancel) d.to = d.from
      d.row.removeAttribute('data-reordering')
      d.row.dataset.settling = ''
      placeRows(d, true)
      d.row.parentElement?.removeAttribute('data-reordering')
      if (reduced.matches) commit(d, cancel)
      else timer = window.setTimeout(() => {
        timer = 0
        commit(d, cancel)
      }, 250)
    }
    const down = (e: PointerEvent) => {
      const target = e.target as Element
      const row = target.closest<HTMLElement>('[data-reorder-id]')
      if (!row || e.button !== 0 || !e.isPrimary || drag || keyboard || timer) return
      if (row.hasAttribute('data-folder-drop') && !target.closest('.dir-row')) return
      // Allow the title and blank row space, but leave action controls alone.
      const control = target.closest('button, input, a')
      if (control && !control.matches('.reorder-handle, .document-title, .folder-toggle')) return
      const handle = (control || row) as HTMLElement
      drag = { ...pickUp(row, handle), pointer: e.pointerId, x: e.clientX, y: e.pageY, started: false }
    }
    const pointerMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.pointer) return
      const dx = e.clientX - drag.x, dy = e.pageY - drag.y
      if (!drag.started && Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 10 : 3)) return
      if (!drag.started) {
        drag.handle.setPointerCapture(e.pointerId)
        if (drag.kind === 'documents') folderDrag.current(Boolean(drag.row.dataset.reorderFolder))
        getSelection()?.removeAllRanges()
      }
      drag.started = true
      drag.row.dataset.reordering = ''
      drag.row.style.setProperty('--reorder-drag', `translate(${dx}px, ${dy}px)`)
      // Pointer capture keeps events on the handle; hit-test underneath the
      // lifted row to find folder targets instead of relying on event.target.
      if (drag.kind === 'documents') {
        drag.row.style.pointerEvents = 'none'
        const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-folder-drop]') ?? null
        drag.row.style.pointerEvents = ''
        const otherFolder = target && (target.dataset.folderDrop || '') !== (drag.row.dataset.reorderFolder || '') ? target : null
        if (drag.folderTarget !== otherFolder) {
          drag.folderTarget?.removeAttribute('data-pointer-drop')
          otherFolder?.setAttribute('data-pointer-drop', '')
          drag.folderTarget = otherFolder
        }
        if (otherFolder) {
          drag.row.parentElement?.removeAttribute('data-reordering')
          drag.rows.forEach(row => {
            if (row !== drag!.row) {
              row.style.transform = ''
              row.style.transitionDelay = '0ms'
            }
          })
          return
        }
      }
      const { tops, from, rows } = drag
      const y = tops[from] + dy
      let to = 0
      while (to + 1 < rows.length && y >= (tops[to] + tops[to + 1]) / 2) to++
      if (to !== drag.to || !drag.row.parentElement?.hasAttribute('data-reordering')) {
        drag.to = to
        move(drag)
      }
    }
    const up = (e: PointerEvent) => { if (e.pointerId === drag?.pointer) finish(false) }
    const cancel = (e: PointerEvent) => { if (e.pointerId === drag?.pointer) finish(true) }
    const finishKeyboard = (cancel: boolean) => {
      if (!keyboard) return
      const k = keyboard
      keyboard = null
      k.handle.setAttribute('aria-pressed', 'false')
      k.row.removeAttribute('data-grabbed')
      commit(k, cancel)
      if (cancel) k.handle.scrollIntoView({ block: 'nearest' })
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && drag?.started) { e.preventDefault(); finish(true); return }
      const handle = (e.target as Element).closest<HTMLButtonElement>('.reorder-handle')
      const row = handle?.closest<HTMLElement>('[data-reorder-id]')
      if (!handle || !row || drag || timer) return
      if (e.repeat && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); return }
      if (!keyboard && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault()
        keyboard = pickUp(row, handle)
        handle.setAttribute('aria-pressed', 'true')
        row.dataset.grabbed = ''
        announce(`Picked up ${label(row)}. Position ${keyboard.from + 1} of ${keyboard.rows.length}. Use arrow keys to move, Space to drop, Escape to cancel.`)
      } else if (keyboard?.row === row) {
        const k = keyboard
        if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
          e.preventDefault()
          finishKeyboard(e.key === 'Escape')
        } else if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
          e.preventDefault()
          k.to = e.key === 'Home' ? 0 : e.key === 'End' ? k.rows.length - 1 : Math.max(0, Math.min(k.rows.length - 1, k.to + (e.key === 'ArrowUp' ? -1 : 1)))
          placeRows(k, false)
          handle.scrollIntoView({ block: 'nearest' })
          announce(`Moved to position ${k.to + 1} of ${k.rows.length}.`)
        }
      }
    }
    const focusout = (e: FocusEvent) => {
      if (keyboard?.handle === e.target) finishKeyboard(false)
    }
    document.addEventListener('pointerdown', down, { signal })
    document.addEventListener('pointermove', pointerMove, { signal })
    document.addEventListener('pointerup', up, { signal })
    document.addEventListener('pointercancel', cancel, { signal })
    document.addEventListener('lostpointercapture', cancel, { signal })
    document.addEventListener('keydown', key, { signal })
    document.addEventListener('focusout', focusout, { signal })
    document.addEventListener('click', event => {
      if (!suppressClick) return
      suppressClick = false
      event.preventDefault()
      event.stopPropagation()
    }, { signal, capture: true })
    return () => { controller.abort(); clearTimeout(timer); if (drag) { drag.folderTarget?.removeAttribute('data-pointer-drop'); reset(drag.rows) }; if (keyboard) reset(keyboard.rows) }
  }, [])
  return status
}
