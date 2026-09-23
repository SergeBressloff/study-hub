import { foldedRanges, foldEffect, unfoldEffect } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import { EditorView, gutter, GutterMarker } from '@codemirror/view'
import { frontmatterEnd } from '@shared/notes'

// A ›/⌄ marker next to line 1 that folds and unfolds the note's frontmatter (Obsidian's
// "properties"). Only notes that have frontmatter get one.

/** The frontmatter's range and, if it's folded, the folded range. */
function frontmatter(
  state: EditorState
): { end: number; fold: { from: number; to: number } | null } | null {
  const end = frontmatterEnd(state.doc.sliceString(0, 20_000))
  if (end === null) return null
  let fold: { from: number; to: number } | null = null
  foldedRanges(state).between(0, end, (from, to) => {
    if (from === 0) fold = { from, to }
  })
  return { end, fold }
}

/** Folds the frontmatter if there is any. Used when a note opens. */
export function foldFrontmatter(view: EditorView): void {
  const fm = frontmatter(view.state)
  if (fm && !fm.fold) view.dispatch({ effects: foldEffect.of({ from: 0, to: fm.end }) })
}

class Toggle extends GutterMarker {
  constructor(readonly folded: boolean) {
    super()
  }
  eq(other: Toggle): boolean {
    return other.folded === this.folded
  }
  toDOM(): Node {
    const el = document.createElement('span')
    el.textContent = this.folded ? '›' : '⌄'
    el.title = this.folded ? 'Show properties' : 'Hide properties'
    el.className =
      'cursor-pointer px-1 text-neutral-400 hover:text-neutral-700 dark:text-neutral-500 dark:hover:text-neutral-200'
    return el
  }
}

export const frontmatterToggle = [
  gutter({
    class: 'cm-frontmatter-gutter',
    lineMarker(view, line) {
      if (line.from !== 0) return null
      const fm = frontmatter(view.state)
      return fm ? new Toggle(fm.fold !== null) : null
    },
    lineMarkerChange: (u) =>
      u.docChanged ||
      u.transactions.some((t) => t.effects.some((e) => e.is(foldEffect) || e.is(unfoldEffect))),
    domEventHandlers: {
      mousedown(view, line) {
        if (line.from !== 0) return false
        const fm = frontmatter(view.state)
        if (!fm) return false
        view.dispatch({
          effects: fm.fold ? unfoldEffect.of(fm.fold) : foldEffect.of({ from: 0, to: fm.end })
        })
        return true
      }
    }
  }),
  EditorView.theme({
    '.cm-gutters': { backgroundColor: 'transparent', border: 'none', color: 'inherit' }
  })
]
