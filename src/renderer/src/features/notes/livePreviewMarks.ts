import { syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'

// Which Markdown marks to hide, as Obsidian's Live Preview does: `#` on headings and the
// `**`, `*`, `~~` and backticks around inline styles. Marks on a line with the cursor (or
// part of a selection) stay visible so they can be edited, while the editor has focus. The file
// itself never changes.

export interface Range {
  from: number
  to: number
}

/** Mark node → the element it must belong to for us to hide it. */
const MARKS: Record<string, (parent: string) => boolean> = {
  HeaderMark: (p) => p.startsWith('ATXHeading'), // not the ===/--- under setext headings
  EmphasisMark: (p) => p === 'Emphasis' || p === 'StrongEmphasis',
  StrikethroughMark: (p) => p === 'Strikethrough',
  CodeMark: (p) => p === 'InlineCode' // not the fences around code blocks
}

/** Line numbers touched by the selection, where marks stay visible. */
function activeLines(state: EditorState): Set<number> {
  const lines = new Set<number>()
  for (const r of state.selection.ranges) {
    const last = state.doc.lineAt(r.to).number
    for (let n = state.doc.lineAt(r.from).number; n <= last; n++) lines.add(n)
  }
  return lines
}

/**
 * The ranges to hide within `within` (the whole note by default), sorted and not overlapping.
 * Without focus the cursor isn't shown, so its line hides its marks too.
 */
export function hiddenMarks(
  state: EditorState,
  within: readonly Range[] = [{ from: 0, to: state.doc.length }],
  focused = true
): Range[] {
  const active = focused ? activeLines(state) : new Set<number>()
  const doc = state.doc
  const out: Range[] = []
  for (const { from, to } of within) {
    syntaxTree(state).iterate({
      from,
      to,
      enter(node) {
        const belongs = MARKS[node.name]
        if (!belongs || !node.node.parent || !belongs(node.node.parent.name)) return
        if (active.has(doc.lineAt(node.from).number)) return
        let start = node.from
        let end = node.to
        if (node.name === 'HeaderMark') {
          // Take the space after an opening `#`, or before a closing one (`## Title ##`).
          if (doc.sliceString(end, end + 1) === ' ') end++
          else if (start > doc.lineAt(start).from && doc.sliceString(start - 1, start) === ' ')
            start--
        }
        const prev = out[out.length - 1]
        if (prev && start < prev.to) return // already covered (overlapping viewport ranges)
        if (end > start) out.push({ from: start, to: end })
      }
    })
  }
  return out
}
