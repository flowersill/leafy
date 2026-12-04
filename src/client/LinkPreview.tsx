import { useEffect, useState } from 'react'
import type { Editor } from '@tiptap/core'

export function LinkPreview({ editor }: { editor: Editor }) {
  const [tooltip, setTooltip] = useState<{ href: string; x: number; y: number } | null>(null)

  useEffect(() => {
    const dom = editor.view.dom
    const host = dom.parentElement
    const updateModifier = (event: MouseEvent | KeyboardEvent) => {
      host?.classList.toggle('links-open-modifier', event.ctrlKey || event.metaKey)
    }
    const clearModifier = () => host?.classList.remove('links-open-modifier')
    const over = (event: MouseEvent) => {
      updateModifier(event)
      const target = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!(target instanceof HTMLAnchorElement) || !dom.contains(target)) return
      const href = target.getAttribute('href')
      if (!href) return
      const rect = target.getBoundingClientRect()
      setTooltip({ href, x: rect.left, y: rect.bottom })
    }
    const out = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (target && !(event.relatedTarget instanceof Node && target.contains(event.relatedTarget))) setTooltip(null)
    }
    const hide = () => setTooltip(null)
    const click = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!(target instanceof HTMLAnchorElement) || !dom.contains(target)) return
      setTooltip(null)
      if (editor.isEditable && !event.ctrlKey && !event.metaKey) return
      const protocol = new URL(target.href, document.baseURI).protocol
      if (!['http:', 'https:', 'mailto:', 'tel:'].includes(protocol)) return
      event.preventDefault()
      event.stopPropagation()
      window.open(target.href, '_blank', 'noopener,noreferrer')
    }
    dom.addEventListener('mouseover', over)
    dom.addEventListener('mouseout', out)
    dom.addEventListener('click', click, true)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    window.addEventListener('keydown', updateModifier)
    window.addEventListener('keyup', updateModifier)
    window.addEventListener('blur', clearModifier)
    return () => {
      clearModifier()
      dom.removeEventListener('mouseover', over)
      dom.removeEventListener('mouseout', out)
      dom.removeEventListener('click', click, true)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
      window.removeEventListener('keydown', updateModifier)
      window.removeEventListener('keyup', updateModifier)
      window.removeEventListener('blur', clearModifier)
    }
  }, [editor])

  return tooltip && (
    <div role="tooltip" className="link-tooltip"
      style={{ left: `clamp(8px, ${tooltip.x}px, calc(100vw - 240px))`, top: tooltip.y + 6 }}>
      {tooltip.href}
    </div>
  )
}
