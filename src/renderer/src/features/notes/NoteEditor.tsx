import { useEffect, useRef } from 'react'
import { minimalSetup } from 'codemirror'
import { EditorView, placeholder } from '@codemirror/view'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { yamlFrontmatter } from '@codemirror/lang-yaml'
import { codeFolding, HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { foldFrontmatter, frontmatterToggle } from './frontmatterToggle'
import { livePreview } from './livePreview'
import { tags } from '@lezer/highlight'

export interface NoteEditorProps {
  /** The note's text. When `version` changes, the editor takes this text (keeping the cursor). */
  doc: string
  version: number
  onChange: (text: string) => void
}

// Markdown styled with Tailwind classes, so light and dark follow the rest of the app.
const markdownStyle = HighlightStyle.define([
  { tag: tags.heading1, class: 'text-xl font-semibold' },
  { tag: tags.heading2, class: 'text-lg font-semibold' },
  { tag: [tags.heading3, tags.heading4, tags.heading5, tags.heading6], class: 'font-semibold' },
  { tag: tags.strong, class: 'font-semibold' },
  { tag: tags.emphasis, class: 'italic' },
  { tag: tags.strikethrough, class: 'line-through' },
  { tag: tags.quote, class: 'text-neutral-600 dark:text-neutral-400' },
  { tag: tags.link, class: 'text-sky-700 dark:text-sky-400' },
  { tag: tags.url, class: 'text-neutral-500 dark:text-neutral-500' },
  { tag: tags.monospace, class: 'font-mono text-[13px] text-rose-700 dark:text-rose-300' },
  // Markup characters (#, *, >, [ ]) and the YAML frontmatter are muted.
  {
    tag: [tags.processingInstruction, tags.meta, tags.contentSeparator],
    class: 'text-neutral-400 dark:text-neutral-500'
  },
  {
    tag: [tags.propertyName, tags.string, tags.definition(tags.propertyName)],
    class: 'text-neutral-500 dark:text-neutral-400'
  }
])

const layout = EditorView.theme({
  '&': { height: '100%', fontSize: '14px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'inherit', lineHeight: '1.6' },
  '.cm-content': { padding: '12px 16px', caretColor: 'currentColor' },
  '.cm-cursor': { borderLeftColor: 'currentColor' }
})

function propertiesPill(_view: EditorView, onclick: (e: Event) => void): HTMLElement {
  const pill = document.createElement('button')
  pill.textContent = 'Properties'
  pill.title = 'Show the frontmatter'
  pill.className =
    'rounded bg-neutral-100 px-1.5 text-xs text-neutral-500 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-700'
  pill.onclick = onclick
  return pill
}

/** A CodeMirror 6 editor for one Markdown note. It edits the text itself, not a rendered copy. */
export function NoteEditor({ doc, version, onChange }: NoteEditorProps): React.JSX.Element {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const onChangeRef = useRef(onChange)
  // True while the editor is taking text from outside, so it isn't reported back as an edit.
  const applying = useRef(false)

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      doc,
      extensions: [
        minimalSetup,
        EditorView.lineWrapping,
        // GitHub-flavoured Markdown (strikethrough, tables, task lists), as Obsidian uses.
        yamlFrontmatter({ content: markdown({ base: markdownLanguage }) }),
        syntaxHighlighting(markdownStyle),
        livePreview,
        layout,
        placeholder('Start writing…'),
        codeFolding({ placeholderDOM: propertiesPill }),
        frontmatterToggle,
        EditorView.updateListener.of((u) => {
          if (u.docChanged && !applying.current) onChangeRef.current(u.state.doc.toString())
        })
      ]
    })
    view.current = v
    // Fold any frontmatter out of the way, as Obsidian does. The pill or the ›/⌄ marker toggles it.
    foldFrontmatter(v)
    return () => v.destroy()
    // The editor is created once. Later text arrives through `version`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Take new text from outside (e.g. the file changed on disk), keeping the cursor where it can.
  useEffect(() => {
    const v = view.current
    if (!v || v.state.doc.toString() === doc) return
    const head = Math.min(v.state.selection.main.head, doc.length)
    applying.current = true
    v.dispatch({
      changes: { from: 0, to: v.state.doc.length, insert: doc },
      selection: { anchor: head }
    })
    applying.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version])

  return (
    <div
      ref={host}
      className="h-full min-h-0 text-neutral-900 dark:text-neutral-100 [&_.cm-selectionBackground]:bg-sky-200! dark:[&_.cm-selectionBackground]:bg-sky-900! [&_.cm-placeholder]:text-neutral-400 dark:[&_.cm-placeholder]:text-neutral-500"
    />
  )
}
