import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

const key = new PluginKey<boolean>('linkEditorSelection')

export function linkSelectionPlugin() {
  return new Plugin<boolean>({
    key,
    state: {
      init: () => false,
      apply: (tr, active) => tr.getMeta(key) ?? active,
    },
    props: {
      decorations(state) {
        const { from, to } = state.selection
        if (!key.getState(state) || from === to) return DecorationSet.empty
        return DecorationSet.create(state.doc, [Decoration.inline(from, to, { class: 'link-editor-selection' })])
      },
    },
    view(view) {
      let alive = true
      const update = () => {
        if (!alive) return
        const active = document.activeElement instanceof Element &&
          !!document.activeElement.closest('.rte-link-editor')
        if (active !== key.getState(view.state)) view.dispatch(view.state.tr.setMeta(key, active))
      }
      const onFocus = () => queueMicrotask(update)
      document.addEventListener('focusin', onFocus)
      document.addEventListener('focusout', onFocus)
      return {
        destroy() {
          alive = false
          document.removeEventListener('focusin', onFocus)
          document.removeEventListener('focusout', onFocus)
        },
      }
    },
  })
}
