import { describe, expect, it } from 'vitest'
import type { ModelsStatus } from './models'
import { routeModel } from './router'

const status = (over: {
  hasKey?: boolean
  state?: ModelsStatus['local']['state']
  localModels?: string[]
}): ModelsStatus => {
  const localModels = over.localModels ?? ['gemma4:26b']
  return {
    claude: { hasKey: over.hasKey ?? true, models: [], defaultModel: 'claude-sonnet-5' },
    local: {
      state: over.state ?? 'running',
      models: localModels.map((id) => ({ id, label: id })),
      defaultModel: localModels[0] ?? null
    }
  }
}

describe('routeModel', () => {
  it('uses each provider’s default model', () => {
    expect(routeModel({ provider: 'claude', localOnly: false, status: status({}) })).toEqual({
      ok: true,
      provider: 'claude',
      model: 'claude-sonnet-5'
    })
    expect(routeModel({ provider: 'local', localOnly: false, status: status({}) })).toEqual({
      ok: true,
      provider: 'local',
      model: 'gemma4:26b'
    })
  })

  it('never sends a local-only module to Claude, even with a key', () => {
    const route = routeModel({ provider: 'claude', localOnly: true, status: status({}) })
    expect(route.ok).toBe(false)
    expect(routeModel({ provider: 'local', localOnly: true, status: status({}) }).ok).toBe(true)
  })

  it('needs a Claude key', () => {
    const route = routeModel({
      provider: 'claude',
      localOnly: false,
      status: status({ hasKey: false })
    })
    expect(route).toMatchObject({ ok: false, error: expect.stringMatching(/API key/) })
  })

  it('explains why a local model isn’t available', () => {
    const route = (s: ModelsStatus): string => {
      const r = routeModel({ provider: 'local', localOnly: false, status: s })
      return r.ok ? 'ok' : r.error
    }
    expect(route(status({ state: 'missing', localModels: [] }))).toMatch(/isn’t installed/)
    expect(route(status({ state: 'stopped', localModels: [] }))).toMatch(/isn’t running/)
    expect(route(status({ localModels: [] }))).toMatch(/No local model/)
  })

  it('takes a specific model, but only an installed local one', () => {
    expect(
      routeModel({
        provider: 'claude',
        model: 'claude-opus-5',
        localOnly: false,
        status: status({})
      })
    ).toMatchObject({ ok: true, model: 'claude-opus-5' })
    expect(
      routeModel({ provider: 'local', model: 'llama3:8b', localOnly: false, status: status({}) }).ok
    ).toBe(false)
  })
})
