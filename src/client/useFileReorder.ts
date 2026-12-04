import { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'

// Adapted from microinteractions.dev/drag-reorder. The list stays in React's
// order during a gesture; transforms provide the preview until it settles.
export function useFileReorder(
  onReorder: (from: string, to: string) => void,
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
    type Drag = {
      pointer: number; handle: HTMLElement; row: HTMLElement; rows: HTMLElement[]
      from: number; to: number; x: number; y: number; pitch: number; started: boolean
      folderTarget?: HTMLElement | null
    }
    let drag: Drag | null = null
    let nativeDrag: Drag | null = null
    let keyboard: { row: HTMLElement; from: number; to: number; rows: HTMLElement[] } | null = null
    let timer = 0
    let suppressClick = false
    const controller = new AbortController()
    const { signal } = controller
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const busy = new WeakMap<HTMLElement, number>()
    const announce = (text: string) => { if (status.current) status.current.textContent = text }
    const rowsOf = (row: HTMLElement) => Array.from(row.parentElement?.querySelectorAll<HTMLElement>(':scope > li[data-reorder-id]') ?? [])
    const label = (row: HTMLElement) => row.dataset.reorderLabel || 'File'
    const reset = (rows: HTMLElement[]) => rows.forEach(row => {
      row.style.transform = ''
      row.style.transitionDelay = ''
      row.style.transition = ''
      row.removeAttribute('data-reordering')
      row.removeAttribute('data-settling')
    })
    const move = (d: Drag) => {
      const now = performance.now()
      d.rows.forEach((row, i) => {
        if (row === d.row) return
        const closed = i > d.from ? i - 1 : i
        const before = closed < d.to
        const distance = before ? d.to - 1 - closed : closed - d.to
        const lean = reduced.matches ? (distance === 0 ? 8 : 0) : 8 * 0.7 ** distance
        const transform = `translateY(${Math.round(((closed - i) * d.pitch + (before ? -lean : lean)) * 100) / 100}px)`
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
        list.style.setProperty('--reorder-line', `${d.to * d.pitch - 2}px`)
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
      folderDrag.current(false)
      if (!cancel && target) {
        d.row.parentElement?.removeAttribute('data-reordering')
        reset(d.rows)
        moveFolder.current(d.row.dataset.reorderId!, target.dataset.folderDrop || '')
        return
      }
      const to = cancel ? d.from : d.to
      d.row.removeAttribute('data-reordering')
      d.row.dataset.settling = ''
      d.row.style.transform = `translateY(${(to - d.from) * d.pitch}px)`
      d.rows.forEach((row, i) => {
        if (row === d.row) return
        const slot = i > d.from && i <= to ? i - 1 : i < d.from && i >= to ? i + 1 : i
        row.style.transitionDelay = '0ms'
        row.style.transform = `translateY(${(slot - i) * d.pitch}px)`
      })
      d.row.parentElement?.removeAttribute('data-reordering')
      const commit = () => {
        // Commit and clear transforms together with transitions disabled: after
        // React moves the nodes, their old transforms must not animate again.
        const list = d.row.parentElement
        if (list) list.dataset.reorderInstant = ''
        if (!cancel && to !== d.from) flushSync(() => callback.current(d.row.dataset.reorderId!, d.rows[to].dataset.reorderId!))
        reset(d.rows)
        if (list) {
          void list.offsetWidth
          delete list.dataset.reorderInstant
        }
        announce(cancel ? `Cancelled moving ${label(d.row)}.` : `Dropped ${label(d.row)} at position ${to + 1} of ${d.rows.length}.`)
      }
      if (reduced.matches) commit()
      else timer = window.setTimeout(commit, 250)
    }
    // Native row dragging is retained for moving files between folders. Show
    // the same gap preview when that drag stays within its original list.
    const nativeStart = (event: DragEvent) => {
      const row = (event.target as Element).closest<HTMLElement>('li[data-reorder-id]')
      if (!row) return
      const rows = rowsOf(row)
      if (rows.length < 2) return
      const from = rows.indexOf(row)
      nativeDrag = {
        pointer: -1, handle: row.querySelector<HTMLButtonElement>('.reorder-handle')!,
        row, rows, from, to: from, x: 0, y: 0,
        pitch: rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top,
        started: false,
      }
    }
    const clearNativePreview = (d: Drag) => {
      d.row.parentElement?.removeAttribute('data-reordering')
      d.row.removeAttribute('data-native-reordering')
      reset(d.rows)
      d.started = false
    }
    const nativeOver = (event: DragEvent) => {
      const d = nativeDrag
      if (!d) return
      const list = d.row.parentElement
      if (!list || !(event.target as Element).closest('.folder-documents')?.isSameNode(list)) {
        if (d.started) clearNativePreview(d)
        return
      }
      event.preventDefault()
      // The list itself is stationary even while its children are translated.
      const top = list.getBoundingClientRect().top
      const height = d.row.offsetHeight
      const to = Math.max(0, Math.min(d.rows.length - 1, Math.round((event.clientY - top - height / 2) / d.pitch)))
      if (!d.started) {
        d.started = true
        d.row.dataset.nativeReordering = ''
      }
      if (to !== d.to || !list.hasAttribute('data-reordering')) {
        d.to = to
        move(d)
      }
    }
    const nativeDrop = (event: DragEvent) => {
      const d = nativeDrag
      if (!d?.started || !(event.target as Element).closest('.folder-documents')?.isSameNode(d.row.parentElement)) return
      event.preventDefault()
      event.stopPropagation()
      const to = d.to
      const list = d.row.parentElement
      if (list) list.dataset.reorderInstant = ''
      clearNativePreview(d)
      nativeDrag = null
      if (to !== d.from) flushSync(() => callback.current(d.row.dataset.reorderId!, d.rows[to].dataset.reorderId!))
      if (list) {
        void list.offsetWidth
        delete list.dataset.reorderInstant
      }
      announce(`Dropped ${label(d.row)} at position ${to + 1} of ${d.rows.length}.`)
    }
    const nativeEnd = () => {
      if (nativeDrag?.started) clearNativePreview(nativeDrag)
      nativeDrag = null
    }
    const down = (e: PointerEvent) => {
      const target = e.target as Element
      const row = target.closest<HTMLElement>('li[data-reorder-id]')
      if (!row || e.button !== 0 || !e.isPrimary || drag) return
      // The title and blank row space can start a drag; tag and action
      // controls must keep their own click behavior.
      const control = target.closest('button, input, a')
      if (control && !control.matches('.reorder-handle, .document-title')) return
      const handle = (control || row) as HTMLElement
      const rows = rowsOf(row)
      const pitch = rows.length > 1
        ? rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top
        : row.offsetHeight
      drag = { pointer: e.pointerId, handle, row, rows, from: rows.indexOf(row), to: rows.indexOf(row), x: e.clientX, y: e.clientY, pitch, started: false }
    }
    const pointerMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.pointer) return
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y
      if (!drag.started && Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 10 : 3)) return
      if (!drag.started) {
        drag.handle.setPointerCapture(e.pointerId)
        folderDrag.current(Boolean(drag.row.dataset.reorderFolder))
        getSelection()?.removeAllRanges()
      }
      drag.started = true
      drag.row.dataset.reordering = ''
      drag.row.style.transform = `translate(${dx}px, ${dy}px)`
      // Pointer capture keeps events on the handle; hit-test underneath the
      // lifted row to find folder targets instead of relying on event.target.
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
      const to = Math.max(0, Math.min(drag.rows.length - 1, Math.round(drag.from + dy / drag.pitch)))
      if (to !== drag.to || !drag.row.parentElement?.hasAttribute('data-reordering')) {
        drag.to = to
        move(drag)
      }
    }
    const up = (e: PointerEvent) => { if (e.pointerId === drag?.pointer) finish(false) }
    const cancel = (e: PointerEvent) => { if (e.pointerId === drag?.pointer) finish(true) }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && drag?.started) { e.preventDefault(); finish(true); return }
      const handle = (e.target as Element).closest<HTMLButtonElement>('.reorder-handle')
      const row = handle?.closest<HTMLElement>('li[data-reorder-id]')
      if (!handle || !row) return
      if (e.repeat && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); return }
      if (!keyboard && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault()
        const rows = rowsOf(row), from = rows.indexOf(row)
        keyboard = { row, rows, from, to: from }
        handle.setAttribute('aria-pressed', 'true')
        row.dataset.grabbed = ''
        announce(`Picked up ${label(row)}. Position ${from + 1} of ${rows.length}. Use arrow keys to move, Space to drop, Escape to cancel.`)
      } else if (keyboard?.row === row) {
        const k = keyboard
        if (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter') {
          e.preventDefault()
          handle.setAttribute('aria-pressed', 'false')
          row.removeAttribute('data-grabbed')
          if (e.key !== 'Escape' && k.to !== k.from) callback.current(row.dataset.reorderId!, k.rows[k.to].dataset.reorderId!)
          announce(e.key === 'Escape' ? `Cancelled moving ${label(row)}.` : `Dropped ${label(row)} at position ${k.to + 1} of ${k.rows.length}.`)
          reset(k.rows)
          keyboard = null
        } else if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
          e.preventDefault()
          k.to = e.key === 'Home' ? 0 : e.key === 'End' ? k.rows.length - 1 : Math.max(0, Math.min(k.rows.length - 1, k.to + (e.key === 'ArrowUp' ? -1 : 1)))
          const pitch = k.rows.length > 1 ? k.rows[1].offsetTop - k.rows[0].offsetTop : 0
          k.rows.forEach((item, i) => {
            const slot = item === row ? k.to : i > k.from && i <= k.to ? i - 1 : i < k.from && i >= k.to ? i + 1 : i
            item.style.transition = 'none'
            item.style.transform = `translateY(${(slot - i) * pitch}px)`
          })
          announce(`Moved to position ${k.to + 1} of ${k.rows.length}.`)
        }
      }
    }
    const focusout = (e: FocusEvent) => {
      if (!keyboard || keyboard.row.contains(e.relatedTarget as Node | null)) return
      const k = keyboard
      keyboard = null
      k.row.querySelector('.reorder-handle')?.setAttribute('aria-pressed', 'false')
      k.row.removeAttribute('data-grabbed')
      if (k.to !== k.from) callback.current(k.row.dataset.reorderId!, k.rows[k.to].dataset.reorderId!)
      reset(k.rows)
      announce(`Dropped ${label(k.row)} at position ${k.to + 1} of ${k.rows.length}.`)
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
    document.addEventListener('dragstart', nativeStart, { signal })
    document.addEventListener('dragover', nativeOver, { signal, capture: true })
    document.addEventListener('drop', nativeDrop, { signal, capture: true })
    document.addEventListener('dragend', nativeEnd, { signal })
    return () => { controller.abort(); clearTimeout(timer); if (drag) { drag.folderTarget?.removeAttribute('data-pointer-drop'); reset(drag.rows) }; if (keyboard) reset(keyboard.rows); if (nativeDrag) clearNativePreview(nativeDrag) }
  }, [])
  return status
}
