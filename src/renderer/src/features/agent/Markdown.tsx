import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

export interface MarkdownProps {
  text: string
}

// Tailwind styles for each Markdown element. Raw HTML in the text is never rendered.
const components: Components = {
  p: ({ node, ...props }) => <p className="my-2 first:mt-0 last:mb-0" {...props} />,
  h1: ({ node, ...props }) => (
    <h3 className="mt-3 mb-1.5 text-sm font-semibold first:mt-0" {...props} />
  ),
  h2: ({ node, ...props }) => (
    <h3 className="mt-3 mb-1.5 text-sm font-semibold first:mt-0" {...props} />
  ),
  h3: ({ node, ...props }) => (
    <h4 className="mt-3 mb-1 text-sm font-semibold first:mt-0" {...props} />
  ),
  h4: ({ node, ...props }) => (
    <h4 className="mt-2 mb-1 text-sm font-medium first:mt-0" {...props} />
  ),
  ul: ({ node, ...props }) => <ul className="my-2 list-disc space-y-1 pl-5" {...props} />,
  ol: ({ node, ...props }) => <ol className="my-2 list-decimal space-y-1 pl-5" {...props} />,
  li: ({ node, ...props }) => <li className="pl-0.5" {...props} />,
  strong: ({ node, ...props }) => (
    <strong className="font-semibold text-neutral-900 dark:text-neutral-50" {...props} />
  ),
  a: ({ node, ...props }) => (
    <a
      className="text-sky-700 underline hover:text-sky-900 dark:text-sky-400 dark:hover:text-sky-300"
      target="_blank"
      rel="noreferrer"
      {...props}
    />
  ),
  blockquote: ({ node, ...props }) => (
    <blockquote
      className="my-2 border-l-2 border-neutral-300 pl-3 text-neutral-600 dark:border-neutral-600 dark:text-neutral-400"
      {...props}
    />
  ),
  code: ({ node, className, ...props }) => (
    <code
      className={`rounded bg-neutral-100 px-1 py-0.5 font-mono text-[0.85em] dark:bg-neutral-800 ${className ?? ''}`}
      {...props}
    />
  ),
  pre: ({ node, ...props }) => (
    <pre
      className="my-2 overflow-x-auto rounded bg-neutral-100 p-2 text-xs dark:bg-neutral-800 [&_code]:bg-transparent [&_code]:p-0"
      {...props}
    />
  ),
  table: ({ node, ...props }) => (
    <div className="my-2 overflow-x-auto">
      <table className="w-full border-collapse text-xs" {...props} />
    </div>
  ),
  th: ({ node, ...props }) => (
    <th
      className="border border-neutral-200 px-2 py-1 text-left font-semibold dark:border-neutral-700"
      {...props}
    />
  ),
  td: ({ node, ...props }) => (
    <td className="border border-neutral-200 px-2 py-1 dark:border-neutral-700" {...props} />
  ),
  hr: () => <hr className="my-3 border-neutral-200 dark:border-neutral-700" />
}

/** An answer's Markdown, styled for the agent pane. */
export function Markdown({ text }: MarkdownProps): React.JSX.Element {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {text}
    </ReactMarkdown>
  )
}
