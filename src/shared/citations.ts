// Page citations in agent answers. A citation is a Markdown link to "#page=12", which the agent
// pane shows as a chip that jumps the Reading pane to that page. Claude's own citations become
// links when its answer is saved (with the cited passage as the link's title); a reference
// written as "(p. 12)", as local models are asked to cite, becomes one when it's shown.

/** Pages a citation points to, inclusive, and the passage it cites if known. */
export interface PageRef {
  from: number
  to: number
  quote?: string
}

/** "p. 12" or "pp. 12–14". */
export const pageLabel = (from: number, to: number): string =>
  from === to ? `p. ${from}` : `pp. ${from}–${to}`

/** The longest cited passage kept for a chip's tooltip. */
const MAX_QUOTE = 280

/** A chip's Markdown: `[p. 12](#page=12 "the cited passage")`. */
export function pageLink({ from, to, quote }: PageRef): string {
  const text = quote?.replace(/\s+/g, ' ').trim()
  if (!text) return `[${pageLabel(from, to)}](#page=${from})`
  const short = text.length > MAX_QUOTE ? `${text.slice(0, MAX_QUOTE - 1).trimEnd()}…` : text
  return `[${pageLabel(from, to)}](#page=${from} "${short.replace(/["\\]/g, (c) => `\\${c}`)}")`
}

/** The page a chip's link goes to, or null for any other link. */
export function pageFromHref(href: string | undefined): number | null {
  const m = href?.match(/^#page=(\d+)$/)
  return m ? Number(m[1]) : null
}

/** A page link already in the text, title included. */
const LINK = /\[[^\]\n]*\]\(#page=\d+(?: "(?:[^"\\]|\\.)*")?\)/g

/** "(p. 12)", "(pp. 12–14)", "(page 12)" and the like, as a model writes them. */
const WRITTEN = /\((?:pp?\.|pages?)\s*(\d+)(?:\s*[–-]\s*(\d+))?\)/gi

/** Applies `fn` to the text between page links, leaving the links as they are. */
function outsideLinks(text: string, fn: (part: string) => string): string {
  let out = ''
  let last = 0
  for (const m of text.matchAll(LINK)) {
    out += fn(text.slice(last, m.index)) + m[0]
    last = m.index + m[0].length
  }
  return out + fn(text.slice(last))
}

/** Turns references written as "(p. 12)" or "(pp. 12–14)" into page links. */
export function linkPageRefs(text: string): string {
  return outsideLinks(text, (part) =>
    part.replace(WRITTEN, (_m, a: string, b?: string) => {
      const from = Number(a)
      const to = b ? Number(b) : from
      return pageLink({ from, to: to >= from ? to : from })
    })
  )
}

/** Page links back to plain "(p. 12)", for sending an answer to another model. */
export function unlinkPageRefs(text: string): string {
  return text.replace(LINK, (link) => `(${link.slice(1, link.indexOf(']'))})`)
}
