import { useState } from 'react'
import type { ClaudeStatus, LocalStatus, ModelOption } from '@shared/models'
import { Modal } from '../workspace/Modal'
import { buttonClass, inputClass } from '../workspace/styles'
import { useModels, type ModelsApi } from './useModels'

export interface SettingsDialogProps {
  onClose: () => void
}

/** Settings (⌘,): the Claude API key and the local models, with each one's default model. */
export function SettingsDialog({ onClose }: SettingsDialogProps): React.JSX.Element {
  const models = useModels()
  return (
    <Modal
      title="Settings"
      onClose={onClose}
      width={540}
      footer={
        <button className={buttonClass.primary} onClick={onClose}>
          Done
        </button>
      }
    >
      {models.status ? (
        <div className="space-y-6 py-1">
          <ClaudeSettings claude={models.status.claude} models={models} />
          <LocalSettings local={models.status.local} models={models} />
        </div>
      ) : (
        <p className="text-neutral-500 dark:text-neutral-400">Loading…</p>
      )}
    </Modal>
  )
}

interface ClaudeSettingsProps {
  claude: ClaudeStatus
  models: ModelsApi
}

function ClaudeSettings({ claude, models }: ClaudeSettingsProps): React.JSX.Element {
  const [key, setKey] = useState('')
  const [replacing, setReplacing] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setMessage(null)
    try {
      await action()
    } finally {
      setBusy(false)
    }
  }

  const save = (): Promise<void> =>
    run(async () => {
      const check = await models.saveKey(key)
      if (check.ok) {
        setKey('')
        setReplacing(false)
        setMessage({ ok: true, text: `Key saved. ${countModels(check.models)} available.` })
      } else setMessage({ ok: false, text: check.error })
    })

  const test = (): Promise<void> =>
    run(async () => {
      const check = await models.checkKey()
      setMessage(
        check.ok
          ? { ok: true, text: `The key works. ${countModels(check.models)} available.` }
          : { ok: false, text: check.error }
      )
    })

  const remove = (): Promise<void> =>
    run(async () => {
      await models.removeKey()
      setConfirmRemove(false)
    })

  const showKeyInput = !claude.hasKey || replacing

  return (
    <section className="space-y-3">
      <SectionTitle title="Claude" subtitle="Anthropic API" />

      {claude.hasKey && !replacing && (
        <div className="flex items-center gap-2">
          <StatusDot tone="good" />
          <span className="flex-1">
            Key saved
            {claude.models.length > 0 && (
              <span className="text-neutral-500 dark:text-neutral-400">
                {' '}
                · {countModels(claude.models)}
              </span>
            )}
          </span>
          <button className={buttonClass.secondary} disabled={busy} onClick={test}>
            Test
          </button>
          <button
            className={buttonClass.secondary}
            disabled={busy}
            onClick={() => setReplacing(true)}
          >
            Replace
          </button>
          {confirmRemove ? (
            <button className={buttonClass.danger} disabled={busy} onClick={remove}>
              Remove key?
            </button>
          ) : (
            <button
              className={buttonClass.secondary}
              disabled={busy}
              onClick={() => setConfirmRemove(true)}
            >
              Remove
            </button>
          )}
        </div>
      )}

      {showKeyInput && (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <input
            type="password"
            autoFocus={replacing}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="Paste an API key (sk-ant-…)"
            aria-label="Claude API key"
            className={`${inputClass} min-w-0 flex-1`}
          />
          <button type="submit" className={buttonClass.primary} disabled={busy || !key.trim()}>
            {busy ? 'Checking…' : 'Save'}
          </button>
          {replacing && (
            <button
              type="button"
              className={buttonClass.secondary}
              onClick={() => {
                setReplacing(false)
                setKey('')
                setMessage(null)
              }}
            >
              Cancel
            </button>
          )}
        </form>
      )}

      {message && <Message ok={message.ok}>{message.text}</Message>}

      {claude.hasKey && claude.models.length > 0 && (
        <ModelSelect
          options={claude.models}
          value={claude.defaultModel}
          onChange={(id) => models.setDefault('claude', id)}
        />
      )}

      <Help>
        Create a key in the{' '}
        <a
          href="https://console.anthropic.com/settings/keys"
          target="_blank"
          rel="noreferrer"
          className="underline hover:text-neutral-900 dark:hover:text-neutral-100"
        >
          Anthropic Console
        </a>
        . API use is billed per token, separately from a Claude subscription. The key is encrypted
        with your Mac’s Keychain and only ever sent to Anthropic.
      </Help>
    </section>
  )
}

interface LocalSettingsProps {
  local: LocalStatus
  models: ModelsApi
}

function LocalSettings({ local, models }: LocalSettingsProps): React.JSX.Element {
  const [checking, setChecking] = useState(false)
  const checkAgain = async (): Promise<void> => {
    setChecking(true)
    try {
      await models.reload()
    } finally {
      setChecking(false)
    }
  }

  return (
    <section className="space-y-3">
      <SectionTitle title="Local models" subtitle="Ollama" />

      <div className="flex items-center gap-2">
        <StatusDot
          tone={local.state === 'running' ? 'good' : local.state === 'stopped' ? 'warn' : 'off'}
        />
        <span className="flex-1">
          {local.state === 'running' && (
            <>
              Running
              <span className="text-neutral-500 dark:text-neutral-400">
                {' '}
                · {countModels(local.models)}
              </span>
            </>
          )}
          {local.state === 'stopped' && 'Installed, but not running'}
          {local.state === 'missing' && 'Not installed'}
        </span>
        <button className={buttonClass.secondary} disabled={checking} onClick={checkAgain}>
          {checking ? 'Checking…' : 'Check again'}
        </button>
      </div>

      {local.state === 'running' && local.defaultModel && (
        <ModelSelect
          options={local.models}
          value={local.defaultModel}
          onChange={(id) => models.setDefault('local', id)}
        />
      )}

      <Help>
        {local.state === 'missing' && (
          <>
            Local models run privately on this Mac, at no cost. Install Ollama from ollama.com or
            with <Code>brew install ollama</Code>, then pull a Gemma model, e.g.{' '}
            <Code>ollama pull gemma4:26b</Code>.
          </>
        )}
        {local.state === 'stopped' && (
          <>
            Open the Ollama app, or run <Code>ollama serve</Code> in Terminal, then check again.
          </>
        )}
        {local.state === 'running' && local.models.length === 0 && (
          <>
            No models yet. Pull a Gemma model in Terminal, e.g. <Code>ollama pull gemma4:26b</Code>,
            then check again.
          </>
        )}
        {local.state === 'running' &&
          local.models.length > 0 &&
          'Local models run privately on this Mac, at no cost.'}
      </Help>
    </section>
  )
}

const countModels = (models: ModelOption[]): string =>
  `${models.length} model${models.length === 1 ? '' : 's'}`

function SectionTitle({ title, subtitle }: { title: string; subtitle: string }): React.JSX.Element {
  return (
    <h3 className="text-xs font-semibold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
      {title}
      <span className="ml-2 font-normal tracking-normal normal-case">{subtitle}</span>
    </h3>
  )
}

function StatusDot({ tone }: { tone: 'good' | 'warn' | 'off' }): React.JSX.Element {
  const colour = {
    good: 'bg-emerald-500 dark:bg-emerald-400',
    warn: 'bg-amber-500 dark:bg-amber-400',
    off: 'bg-neutral-300 dark:bg-neutral-600'
  }[tone]
  return <span className={`inline-block size-2 shrink-0 rounded-full ${colour}`} />
}

function ModelSelect({
  options,
  value,
  onChange
}: {
  options: ModelOption[]
  value: string
  onChange: (id: string) => void
}): React.JSX.Element {
  return (
    <label className="flex items-center gap-3">
      <span className="shrink-0 text-neutral-600 dark:text-neutral-300">Default model</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputClass} min-w-0 flex-1`}
      >
        {options.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function Message({ ok, children }: { ok: boolean; children: React.ReactNode }): React.JSX.Element {
  return (
    <p
      role={ok ? 'status' : 'alert'}
      className={ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}
    >
      {children}
    </p>
  )
}

function Help({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <p className="text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">{children}</p>
  )
}

function Code({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <code className="rounded bg-neutral-100 px-1 py-0.5 text-[11px] text-neutral-800 dark:bg-neutral-700 dark:text-neutral-200">
      {children}
    </code>
  )
}
