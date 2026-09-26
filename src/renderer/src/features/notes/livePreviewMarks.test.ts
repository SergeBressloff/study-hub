import { describe, expect, it } from 'vitest'
import { EditorSelection, EditorState } from '@codemirror/state'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { yamlFrontmatter } from '@codemirror/lang-yaml'
import { hiddenMarks } from './livePreviewMarks'

/** Builds a note with the editor's language; `|` in `text` marks the cursor (default: the end). */
function note(text: string, selection?: EditorSelection): EditorState {
  const at = text.indexOf('|')
  const doc = at >= 0 ? text.slice(0, at) + text.slice(at + 1) : text
  return EditorState.create({
    doc,
    selection: selection ?? { anchor: at >= 0 ? at : doc.length },
    extensions: [yamlFrontmatter({ content: markdown({ base: markdownLanguage }) })]
  })
}

/** The note as displayed: hidden ranges cut out. */
function shown(state: EditorState): string {
  let text = state.doc.toString()
  for (const r of hiddenMarks(state).reverse()) text = text.slice(0, r.from) + text.slice(r.to)
  return text
}

describe('hiddenMarks', () => {
  it('hides # and its space on headings away from the cursor', () => {
    expect(shown(note('# Title\n## Sub ##\n|'))).toBe('Title\nSub\n')
  })

  it('keeps the marks on the cursor line', () => {
    expect(shown(note('# Ti|tle\n## Sub'))).toBe('# Title\nSub')
  })

  it('hides the cursor line too when the editor has no focus', () => {
    const state = note('# Ti|tle')
    expect(hiddenMarks(state, undefined, false)).toEqual([{ from: 0, to: 2 }])
  })

  it('keeps marks on every line of a selection', () => {
    const state = note('# A\n# B\n# C\n', EditorSelection.single(0, 5))
    expect(shown(state)).toBe('# A\n# B\nC\n')
  })

  it('hides bold, italic, strikethrough and inline code marks', () => {
    expect(shown(note('**b** *i* ~~s~~ `c`\n|'))).toBe('b i s c\n')
  })

  it('leaves code fences, setext underlines, lists and links alone', () => {
    const text = '```\ncode\n```\nTitle\n===\n- item\n[a](b)\n|'
    expect(shown(note(text))).toBe(text.replace('|', ''))
  })

  it('works on the Markdown under frontmatter', () => {
    expect(shown(note('---\ntags: x\n---\n# Title\n|'))).toBe('---\ntags: x\n---\nTitle\n')
  })

  it('only looks inside the given ranges', () => {
    const state = note('# A\n# B\n|')
    expect(hiddenMarks(state, [{ from: 4, to: 7 }])).toEqual([{ from: 4, to: 6 }])
  })
})
