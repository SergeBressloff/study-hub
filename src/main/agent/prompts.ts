// The agent's system prompts. Keep each one stable for a given reading (no dates or ids):
// Claude caches the conversation from the start of the system prompt, so any change to it
// makes the next question pay full price again.

/** What the model can see of the reading itself. */
export type ReadingAccess =
  /** Claude, with the PDF attached at the start of the chat. */
  | { kind: 'pdf' }
  /** Claude, with the text attached as a document, one block per page (`from`–`to` in full). */
  | { kind: 'document'; from: number; to: number; pageCount: number }
  /** A local model, with pages `from`–`to` of the reading's text in the system prompt. */
  | { kind: 'text'; from: number; to: number; pageCount: number }
  /** The PDF has no text (`scanned`) or couldn't be read, and can't go to Claude whole. */
  | { kind: 'unreadable'; scanned: boolean }

export interface PromptInfo {
  title: string
  moduleName: string
  access: ReadingAccess
}

const CANT_READ =
  'When a question depends on what it says, say so plainly, and answer from general knowledge only where you can, making clear that you’re doing that.'

const CITE =
  'Citations are turned on: cite the passages you draw on, so the student can jump to the page.'

/** Says which pages the model has, when a long reading doesn't fit whole. */
const partial = (from: number, to: number, pageCount: number, rest: string): string =>
  from === 1 && to === pageCount
    ? ''
    : ` It’s too long to include in full, so you have pages ${from}–${to} of ${pageCount}, around where the student is reading${rest}. If a question needs other pages, say which, and suggest the student goes to them and asks again.`

function accessLines(access: ReadingAccess): string {
  switch (access.kind) {
    case 'pdf':
      return `The reading is attached as a PDF at the start of the chat, so you can read its text and see its pages. ${CITE}`
    case 'document':
      return `The reading’s text is attached as a document at the start of the chat, one block per page. Its figures and images aren’t included.${partial(access.from, access.to, access.pageCount, ', and the other pages say "(left out to fit)"')} ${CITE}`
    case 'unreadable':
      return access.scanned
        ? `The reading has no text layer (it’s probably a scan), so you can’t read it. ${CANT_READ}`
        : `The reading’s text couldn’t be read from its PDF, so you can’t see it. ${CANT_READ}`
    case 'text':
      return `The reading’s text is below, inside <reading> tags, with each page marked like [Page 12]. Its figures and images aren’t included.${partial(access.from, access.to, access.pageCount, '')} When you draw on the reading, cite the page in brackets, like (p. 12), so the student can jump to it. Take the number from the [Page 12] mark above the passage, never from a page number printed in the text: in a journal or a book, the two are different.`
  }
}

/** The chat's system prompt. */
export function chatSystemPrompt({ title, moduleName, access }: PromptInfo): string {
  return `You are the study assistant in Study Hub, a desktop app where a student reads PDFs, highlights them and writes notes, with you alongside.

The student has "${title}" open, a reading for their module "${moduleName}".

${accessLines(access)} Never invent quotes, page numbers or details of the reading.

The student’s own material comes inside <study_context> tags: the page they’re on in the Reading pane, their highlights (the quoted text, with any comment they wrote) and their note on this reading. A newer version replaces an older one, and parts that aren’t repeated haven’t changed. Use it to tailor your help: build on what they’ve noticed and written, and point to their highlights or note when it helps.

Help the student understand, not just finish: explain ideas clearly, check their reasoning, and point out gaps or misreadings kindly and directly. Keep answers concise and well organised, in Markdown (short paragraphs, lists where they help). Use British English.`
}
