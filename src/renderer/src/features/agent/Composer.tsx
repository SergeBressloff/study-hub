import { useRef, useState } from 'react'
import type { Provider } from '@shared/models'
import type { Route } from '@shared/router'

export interface ComposerProps {
  provider: Provider
  onProviderChange: (provider: Provider) => void
  /** The module is local-only, so Claude can't be chosen. */
  localOnly: boolean
  /** Where the next question would go, or why it can't be sent. Null while loading. */
  route: Route | null
  modelLabel: string
  streaming: boolean
  /** Returns false if the question couldn't be sent, so the text is put back. */
  onSend: (text: string) => Promise<boolean>
  onStop: () => void
  /** Refreshes the model status and the module's settings. */
  onFocus: () => void
  /** Shown above the box, e.g. what the agent would get with the question. */
  header?: React.ReactNode
}

const MAX_HEIGHT = 160

/** The question box, with the Claude ⇄ Local switch and Send (or Stop while answering). */
export function Composer({
  provider,
  onProviderChange,
  localOnly,
  route,
  modelLabel,
  streaming,
  onSend,
  onStop,
  onFocus,
  header
}: ComposerProps): React.JSX.Element {
  const [text, setText] = useState('')
  const box = useRef<HTMLTextAreaElement>(null)

  const fit = (): void => {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`
  }

  const canSend = !streaming && route?.ok === true && text.trim() !== ''

  const send = async (): Promise<void> => {
    if (!canSend) return
    const question = text
    setText('')
    requestAnimationFrame(fit)
    if (!(await onSend(question))) {
      setText(question)
      requestAnimationFrame(fit)
    }
  }

  return (
    <div className="border-t border-neutral-200 p-2 dark:border-neutral-800">
      {header}
      <div className="rounded-lg border border-neutral-300 bg-white focus-within:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:focus-within:border-neutral-500">
        <textarea
          ref={box}
          rows={2}
          value={text}
          onFocus={onFocus}
          onChange={(e) => {
            setText(e.target.value)
            fit()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }}
          placeholder="Ask about this reading…"
          aria-label="Question"
          className="block w-full resize-none bg-transparent px-2.5 pt-2 text-sm text-neutral-900 outline-none placeholder:text-neutral-400 dark:text-neutral-100 dark:placeholder:text-neutral-500"
          style={{ maxHeight: MAX_HEIGHT }}
        />
        <div className="flex items-center gap-2 px-1.5 pt-1 pb-1.5">
          <div
            role="radiogroup"
            aria-label="Model"
            className="flex shrink-0 rounded-md bg-neutral-100 p-0.5 text-xs dark:bg-neutral-800"
          >
            {(['claude', 'local'] as const).map((p) => {
              const disabled = p === 'claude' && localOnly
              const selected = provider === p
              return (
                <button
                  key={p}
                  role="radio"
                  aria-checked={selected}
                  disabled={disabled}
                  title={
                    disabled ? 'This module is local-only, so it never goes to Claude.' : undefined
                  }
                  onClick={() => onProviderChange(p)}
                  className={`rounded px-2 py-0.5 ${
                    selected
                      ? 'bg-white text-neutral-900 shadow-sm dark:bg-neutral-600 dark:text-neutral-50'
                      : 'text-neutral-500 hover:text-neutral-800 disabled:opacity-40 disabled:hover:text-neutral-500 dark:text-neutral-400 dark:hover:text-neutral-200'
                  }`}
                >
                  {p === 'claude' ? 'Claude' : 'Local'}
                </button>
              )
            })}
          </div>
          <span
            className="min-w-0 flex-1 truncate text-[11px] text-neutral-400 dark:text-neutral-500"
            title={modelLabel}
          >
            {modelLabel}
          </span>
          {streaming ? (
            <button
              onClick={onStop}
              title="Stop"
              aria-label="Stop"
              className="flex size-7 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-white hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
            >
              <span className="size-2.5 rounded-[2px] bg-current" />
            </button>
          ) : (
            <button
              onClick={send}
              disabled={!canSend}
              title="Send (↩)"
              aria-label="Send"
              className="flex size-7 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-white hover:bg-neutral-700 disabled:opacity-30 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
            >
              <svg
                viewBox="0 0 24 24"
                className="size-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.25}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 19V5M5 12l7-7 7 7" />
              </svg>
            </button>
          )}
        </div>
      </div>
      {route && !route.ok && (
        <p className="mt-1.5 px-1 text-xs text-amber-700 dark:text-amber-400">{route.error}</p>
      )}
    </div>
  )
}
