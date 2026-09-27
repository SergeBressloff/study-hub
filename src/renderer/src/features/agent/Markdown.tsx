import { createContext, useContext } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { linkPageRefs, pageFromHref } from '@shared/citations'

export interface MarkdownProps {
  text: string
  /** A page citation was clicked. Without it, citations show as plain text. */
  onPage?: (page: number) => void
}

/**
 * What a clicked page citation calls. It reaches the links through context, so the components
 * below never change: new ones would make React rebuild every link on each render.
 */
const PageLinkContext = createContext<((page: number) => void) | undefined>(undefined)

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
  a: ({ node, ...props }) => <Link {...props} />,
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

/**
 * An answer's Markdown, styled for the agent pane. Page citations (links to "#page=12", and
 * references written as "(p. 12)") show as chips that go to the page.
 */
export function Markdown({ text, onPage }: MarkdownProps): React.JSX.Element {
  return (
    <PageLinkContext.Provider value={onPage}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {linkPageRefs(text)}
      </ReactMarkdown>
    </PageLinkContext.Provider>
  )
}

/** A link: a page chip for a citation, otherwise a web link that opens in the browser. */
function Link({
  href,
  title,
  children,
  ...props
}: React.AnchorHTMLAttributes<HTMLAnchorElement>): React.JSX.Element {
  const onPage = useContext(PageLinkContext)
  const page = pageFromHref(href)
  if (page === null) {
    return (
      <a
        className="text-sky-700 underline hover:text-sky-900 dark:text-sky-400 dark:hover:text-sky-300"
        target="_blank"
        rel="noreferrer"
        href={href}
        title={title}
        {...props}
      >
        {children}
      </a>
    )
  }
  if (!onPage) return <span>{children}</span>
  return (
    <PageChip page={page} quote={title} onClick={() => onPage(page)}>
      {children}
    </PageChip>
  )
}

/** A page citation. Hovering shows the passage it cites, when the model said which. */
function PageChip({
  page,
  quote,
  onClick,
  children
}: {
  page: number
  quote?: string
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <button
      type="button"
      data-page-link={page}
      onClick={onClick}
      title={quote ? `“${quote}”` : `Go to page ${page}`}
      className="rounded bg-sky-50 px-1 py-px align-baseline text-[0.8em] font-medium whitespace-nowrap text-sky-700 hover:bg-sky-100 hover:text-sky-900 dark:bg-sky-950 dark:text-sky-300 dark:hover:bg-sky-900 dark:hover:text-sky-100"
    >
      {children}
    </button>
  )
}
