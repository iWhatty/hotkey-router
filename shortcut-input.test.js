import { describe, expect, it, vi } from 'vitest'
import { createRouter } from './core.js'
import { parseHotkey } from './parse.js'
import { trigger } from './testing.js'
import { validateCombo } from './validate.js'

describe('shortcut token boundaries', () => {
  it.each(['ctrl++x', 'ctrl+k+', 'ctrl+code:KeyK-junk', 'ctrl+code:'])('rejects %s consistently', (input) => {
    expect(() => parseHotkey(input)).toThrow(/Invalid hotkey/)
    expect(validateCombo(input).ok).toBe(false)
  })

  it.each([
    ['+', { key: '+', shift: false }, 'keydown'],
    ['ctrl++', { key: '+', ctrl: true }, 'keydown'],
    ['++', { key: '+', shift: true }, 'keydown'],
    ['^!code:KeyX up', { code: 'KeyX', ctrl: true, alt: true }, 'keyup'],
  ])('preserves %s', (input, combo, type) => {
    expect(parseHotkey(input)).toMatchObject({ combo, type })
  })
})

describe('synthetic physical chord fidelity', () => {
  it.each([
    ['Slash', '?', '/'],
    ['Digit1', '!', '1'],
    ['KeyK', 'K', 'j'],
  ])('matches the shifted US event for %s', (code, key, wrongKey) => {
    const router = createRouter()
    const match = vi.fn()
    const mismatch = vi.fn()
    router.bind('shift+' + key, match)
    router.bind('shift+' + wrongKey, mismatch)
    const event = new KeyboardEvent('keydown', { key, code, shiftKey: true })

    expect(router.dispatch(event, 'keydown')).toBe(true)
    expect(trigger(router, 'shift+code:' + code)).toBe(true)
    expect(match).toHaveBeenCalledTimes(2)
    expect(match.mock.calls[1][0]).toMatchObject({ key, code, shiftKey: true })
    expect(mismatch).not.toHaveBeenCalled()
  })

  it('carries the physical code for an explicitly typed plus', () => {
    const router = createRouter()
    const handler = vi.fn()
    router.bind('shift+code:Equal', handler)
    expect(trigger(router, 'shift++')).toBe(true)
    expect(handler.mock.calls[0][0]).toMatchObject({ key: '+', code: 'Equal' })
  })

  it('keeps a typed shifted character from matching an unshifted physical binding', () => {
    const router = createRouter()
    const typed = vi.fn()
    const physical = vi.fn()
    router.bind('ctrl+?', typed)
    router.bind('ctrl+code:Slash', physical, null, { priority: 10 })
    expect(trigger(router, 'ctrl+?')).toBe(true)
    expect(typed).toHaveBeenCalledOnce()
    expect(physical).not.toHaveBeenCalled()
  })
})
