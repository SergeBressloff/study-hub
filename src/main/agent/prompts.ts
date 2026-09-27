// The agent's system prompts. Keep each one stable for a given reading (no dates or ids):
// Claude caches the conversation from the start of the system prompt, so any change to it
// makes the next question pay full price again.

/** What the model can see of the reading itself. */
export type ReadingAccess =
  /** Claude, until it gets the PDF itself. */
  | { kind: 'none' }
  /** A local model, with pages `from`–`to` of the reading's text in the system prompt. */
  | { kind: 'text'; from: number; to: number; pageCount: number }
  /** A local model, when the PDF has no text (`scanned`) or its text couldn't be read. */
  | { kind: 'unreadable'; scanned: boolean }

export interface PromptInfo {
  title: string
  moduleName: string
  access: ReadingAccess
}

const CANT_READ =
  'When a question depends on what it says, say so plainly, and answer from general knowledge only where you can, making clear that you’re doing that.'

function accessLines(access: ReadingAccess): string {
  switch (access.kind) {
    case 'none':
      return `You can’t see the reading’s text yet. ${CANT_READ}`
    case 'unreadable':
      return access.scanned
        ? `The reading has no text layer (it’s probably a scan), so you can’t read it. ${CANT_READ}`
        : `The reading’s text couldn’t be read from its PDF, so you can’t see it. ${CANT_READ}`
    case 'text': {
      const part =
        access.from === 1 && access.to === access.pageCount
          ? ''
          : ` It’s too long to include in full, so you have pages ${access.from}–${access.to} of ${access.pageCount}, around where the student is reading. If a question needs other pages, say which, and suggest the student goes to them and asks again.`
      return `The reading’s text is below, inside <reading> tags, with each page marked like [Page 12]. Its figures and images aren’t included.${part} When you draw on the reading, cite the page in brackets, like (p. 12), so the student can jump to it.`
    }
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
