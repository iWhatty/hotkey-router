import { expect, it, vi } from 'vitest'
import { createRouter } from './core.js'

const press = (router, key = 'k', code = 'KeyK') =>
  router.dispatch(new KeyboardEvent('keydown', { key, code, ctrlKey: true }), 'keydown')

it('publishes the entire plugin before onBind and rejects the same name during notification', () => {
  const router = createRouter()
  const second = vi.fn()
  const nested = vi.fn()
  let duplicate
  let secondWasVisible
  router.onBind(({ raw }) => {
    if (raw !== 'ctrl+k') return
    secondWasVisible = press(router, 'l', 'KeyL')
    try {
      router.registerPlugin('palette', { 'ctrl+j': nested })
    } catch (error) {
      duplicate = error
    }
  })

  const off = router.registerPlugin('palette', { 'ctrl+k': vi.fn(), 'ctrl+l': second })
  expect(secondWasVisible).toBe(true)
  expect(second).toHaveBeenCalledOnce()
  expect(duplicate?.message).toMatch(/already registered/)
  off()
  expect(press(router, 'k')).toBe(false)
  expect(press(router, 'l', 'KeyL')).toBe(false)
  expect(press(router, 'j', 'KeyJ')).toBe(false)
  expect(nested).not.toHaveBeenCalled()
})

it('leaves the registry and bind subscribers untouched if an option throws', () => {
  const router = createRouter()
  const first = vi.fn()
  const hook = vi.fn()
  router.onBind(hook)

  expect(() => router.registerPlugin('palette', {
    'ctrl+k': first,
    'ctrl+l': [vi.fn(), { get priority() { throw new Error('bad option') } }],
  })).toThrow('bad option')
  expect(press(router)).toBe(false)
  expect(first).not.toHaveBeenCalled()
  expect(hook).not.toHaveBeenCalled()
  expect(() => router.registerPlugin('palette', { 'ctrl+k': first })).not.toThrow()
})

it('does not replace a plugin registered during another plugin’s preparation', () => {
  const router = createRouter()
  const nested = vi.fn()
  const outer = vi.fn()

  expect(() => router.registerPlugin('palette', {
    'ctrl+k': [outer, {
      get priority() {
        router.registerPlugin('palette', { 'ctrl+l': nested })
        return 1
      },
    }],
  })).toThrow(/already registered/)
  expect(press(router)).toBe(false)
  expect(press(router, 'l', 'KeyL')).toBe(true)
  expect(nested).toHaveBeenCalledOnce()
  router.unregisterPlugin('palette')
  expect(press(router, 'l', 'KeyL')).toBe(false)
})

it('discards a removed exact candidate and gives the fallback a turn', () => {
  const router = createRouter()
  const removed = vi.fn()
  const fallback = vi.fn()
  const off = router.bind('ctrl+л', removed)
  router.bind('ctrl+code:KeyK', vi.fn(), null, {
    when() {
      off()
      return false
    },
  })
  router.bind('ctrl+k', fallback)

  expect(press(router, 'л')).toBe(true)
  expect(fallback).toHaveBeenCalledOnce()
  expect(removed).not.toHaveBeenCalled()
})

it('uses only bindings present when dispatch starts, even across lookup keys', () => {
  const router = createRouter()
  const first = vi.fn()
  const later = vi.fn()
  const add = vi.fn(() => router.bind('ctrl+code:KeyK', later, null, { priority: 1 }))
  router.bind('ctrl+k', first, null, {
    when() {
      if (!add.mock.calls.length) add()
      return true
    },
  })

  expect(press(router)).toBe(true)
  expect(first).toHaveBeenCalledOnce()
  expect(later).not.toHaveBeenCalled()
  expect(press(router)).toBe(true)
  expect(later).toHaveBeenCalledOnce()
})

it('consumes a once binding at most once when its guard dispatches synchronously', () => {
  const router = createRouter()
  const handler = vi.fn()
  let nested = false
  router.bind('ctrl+k', handler, null, {
    once: true,
    when() {
      if (!nested) {
        nested = true
        press(router)
      }
      return true
    },
  })

  expect(press(router)).toBe(false)
  expect(handler).toHaveBeenCalledOnce()
  expect(press(router)).toBe(false)
})
