import { RangeSetBuilder } from '@codemirror/state'
import { syntaxTree } from '@codemirror/language'
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate
} from '@codemirror/view'
import { hiddenMarks } from './livePreviewMarks'

// Hides Markdown marks away from the cursor (see `livePreviewMarks.ts`). Only the visible part
// of the note is checked, and the hidden marks are recomputed when the text, selection,
// viewport, focus or parse changes.

const hide = Decoration.replace({})

function build(view: EditorView): DecorationSet {
  // The editor itself having focus, even if the window doesn't (so switching apps changes nothing).
  const focused = view.root.activeElement === view.contentDOM
  const builder = new RangeSetBuilder<Decoration>()
  for (const { from, to } of hiddenMarks(view.state, view.visibleRanges, focused))
    builder.add(from, to, hide)
  return builder.finish()
}

export const livePreview = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = build(view)
    }
    update(u: ViewUpdate): void {
      if (
        u.docChanged ||
        u.selectionSet ||
        u.viewportChanged ||
        syntaxTree(u.state) !== syntaxTree(u.startState)
      )
        this.decorations = build(u.view)
    }
  },
  {
    decorations: (p) => p.decorations,
    eventHandlers: {
      focus(_e, view) {
        this.decorations = build(view)
        view.dispatch({}) // redraw with the new decorations
      },
      blur(_e, view) {
        this.decorations = build(view)
        view.dispatch({})
      }
    }
  }
)
