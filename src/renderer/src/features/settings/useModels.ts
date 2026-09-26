import { useCallback, useEffect, useState } from 'react'
import type { KeyCheck, ModelsStatus, Provider } from '@shared/models'

export interface ModelsApi {
  /** Null while loading. */
  status: ModelsStatus | null
  reload: () => Promise<void>
  saveKey: (key: string) => Promise<KeyCheck>
  checkKey: () => Promise<KeyCheck>
  removeKey: () => Promise<void>
  setDefault: (provider: Provider, modelId: string) => Promise<void>
}

/** The model settings: the Claude key's state, the model lists and each provider's default. */
export function useModels(): ModelsApi {
  const [status, setStatus] = useState<ModelsStatus | null>(null)

  const reload = useCallback(async () => {
    setStatus(await window.api.invoke('models:status'))
  }, [])

  useEffect(() => {
    let cancelled = false
    window.api.invoke('models:status').then((s) => {
      if (!cancelled) setStatus(s)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const saveKey = useCallback(
    async (key: string) => {
      const check = await window.api.invoke('models:saveClaudeKey', key)
      if (check.ok) await reload()
      return check
    },
    [reload]
  )

  const checkKey = useCallback(async () => {
    const check = await window.api.invoke('models:checkClaudeKey')
    if (check.ok) await reload()
    return check
  }, [reload])

  const removeKey = useCallback(async () => {
    await window.api.invoke('models:removeClaudeKey')
    await reload()
  }, [reload])

  const setDefault = useCallback(async (provider: Provider, modelId: string) => {
    setStatus((s) => s && { ...s, [provider]: { ...s[provider], defaultModel: modelId } })
    await window.api.invoke('models:setDefault', provider, modelId)
  }, [])

  return { status, reload, saveKey, checkKey, removeKey, setDefault }
}
