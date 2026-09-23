import { describe, expect, it } from 'vitest'
import { appTitle } from './greeting'

describe('appTitle', () => {
  it('includes the module name when given', () => {
    expect(appTitle('Philosophy 101')).toBe('Study Hub — Philosophy 101')
  })
  it('falls back to the app name', () => {
    expect(appTitle()).toBe('Study Hub')
  })
})
