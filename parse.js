// parse.js
// The one hotkey-string parser. The core router binds with it; sites,
// validate and format read combos with it, so `opt`, `ctrl++`, `^k` and
// `mod` mean the same thing everywhere. No state, no side effects.

import { ownValue } from './lookup.js'
import { detectPlatform } from './platform.js'

// `mod` is the platform's primary modifier: meta on macOS, ctrl elsewhere.
const DEFAULT_PLATFORM = detectPlatform()

const modifierTokens = new Set(['ctrl', 'shift', 'alt', 'meta', 'mod'])

const ahkPrefixMap = new Map([
  ['^', 'ctrl'],  // Ctrl
  ['!', 'alt'],   // Alt
  ['+', 'shift'], // Shift
  ['#', 'meta'],  // Win / Command
])

export const keyAliases = Object.freeze({
  // common
  esc: 'escape',
  escape: 'escape',
  space: ' ',
  spacebar: ' ',
  enter: 'enter',
  return: 'enter',
  del: 'delete',
  delete: 'delete',
  backspace: 'backspace',
  tab: 'tab',

  // arrows
  up: 'arrowup',
  down: 'arrowdown',
  left: 'arrowleft',
  right: 'arrowright',

  // navigation
  home: 'home',
  end: 'end',
  pageup: 'pageup',
  pagedown: 'pagedown',
  pgup: 'pageup',
  pgdn: 'pagedown',

  // modifiers (words)
  cmd: 'meta',
  command: 'meta',
  win: 'meta',
  meta: 'meta',
  control: 'ctrl',
  ctrl: 'ctrl',
  option: 'alt',
  opt: 'alt',
  alt: 'alt',
  shift: 'shift',

  // modifiers (symbols)
  '⌘': 'meta',
  '⌃': 'ctrl',
  '⌥': 'alt',
  '⇧': 'shift',

  // cross-platform "mod", resolved per platform while parsing
  mod: 'mod',

  // plus key ergonomics
  plus: '+',
})

export function normalizeKey(key) {
  const original = String(key ?? '')
  // A lone space IS the spacebar key — `.trim()` would erase it to '', so guard
  // on the ORIGINAL before trimming. (The `space`/`spacebar` aliases resolve to
  // ' ' and land here; without this, `space` bindings collapse to no base key.)
  if (original === ' ') return ' '
  const trimmed = original.trim()
  const k = trimmed.toLowerCase()
  return ownValue(keyAliases, k) ?? k
}

// Match the full token and keep KeyboardEvent.code's original case.
const CODE_TOKEN_RE = /^code:([a-z][a-z0-9_]*)$/i

/**
 * Lenient parse: never throws. `error` holds the message `parseHotkey` would
 * throw; the combo is filled in as far as the string allows.
 *
 * @param {string} hotkeyStr
 * @param {{ platform?: string | null }} [opts]
 */
export function readHotkey(hotkeyStr, { platform = DEFAULT_PLATFORM } = {}) {
  const raw = String(hotkeyStr || '').trim()
  let error = null
  const fail = (msg) => { error = error || `Invalid hotkey "${hotkeyStr}": ${msg}` }

  // Detect ' up' suffix case-insensitively so 'Alt UP' works the same as 'alt up'.
  const isUp = /\s+up$/i.test(raw)
  const baseRaw = isUp ? raw.replace(/\s+up$/i, '').trim() : raw

  const combo = {
    ctrl: false, shift: false, alt: false, meta: false,
    key: null, code: null, bareModifier: null,
  }
  const setMod = (mod) => {
    if (mod === 'mod') combo[platform === 'mac' ? 'meta' : 'ctrl'] = true
    else combo[mod] = true
  }

  // --- AHK-style prefix modifiers ---
  // Examples:
  //  ^k    => ctrl+k
  //  !k    => alt+k
  //  +k    => shift+k
  //  #k    => meta+k
  //  ^!k   => ctrl+alt+k
  //  !code:KeyX => alt+code:KeyX
  //
  // We strip these BEFORE both the code-token extraction AND the lowercase
  // pass, because the AHK prefix chars (^ ! + #) are case-stable, and the
  // remainder may contain a case-sensitive `code:KeyX` token that must survive.
  // A lone prefix character is the key itself: '+', '#', '!' and '^' bind
  // that character, and '^+' is Ctrl with '+'.
  let stripped = baseRaw
  while (stripped.length > 1) {
    const mod = ahkPrefixMap.get(stripped[0]) ?? null
    if (!mod) break
    setMod(mod)
    stripped = stripped.slice(1).trimStart()
  }

  // A trailing separator and '+' key are valid in "ctrl++". Other empty
  // tokens are errors, including the dangling separator in "ctrl+k+".
  const plus = /\+\s*\+$/.exec(stripped)
  const parts = stripped === '+' ? ['+'] : (plus ? stripped.slice(0, plus.index) : stripped).split('+')
  if (plus) parts.push('+')
  let bases = 0
  for (const token of parts) {
    const part = token.trim()
    if (!part) {
      if (stripped) fail('missing token between or after + separators')
      continue
    }
    const key = normalizeKey(part)
    if (key.startsWith('code:')) {
      const code = CODE_TOKEN_RE.exec(part)
      if (!code) fail('expected a complete code: token (e.g. "code:KeyK")')
      else if (combo.code) fail('multiple code: tokens not supported')
      else combo.code = code[1]
      bases++
    } else if (modifierTokens.has(key)) {
      if (bases) fail('modifiers must come before the base key (e.g. "ctrl+k", not "k+ctrl")')
      setMod(key)
    } else {
      combo.key = key
      bases++
    }
  }
  if (bases > 1) fail('use one base key (e.g. "ctrl+k"), or one code: token')

  // If no base key/code is set, this might be a bare-modifier binding ('alt' / 'ctrl').
  // Allow exactly ONE modifier with no other tokens. Multi-modifier bare bindings
  // (e.g. 'ctrl+alt') are intentionally rejected — add a base key for those.
  if (!combo.key && !combo.code) {
    const modCount =
      (combo.ctrl ? 1 : 0) + (combo.shift ? 1 : 0) +
      (combo.alt ? 1 : 0) + (combo.meta ? 1 : 0)

    if (modCount === 1) {
      combo.bareModifier =
        combo.ctrl ? 'ctrl' :
        combo.shift ? 'shift' :
        combo.alt ? 'alt' : 'meta'
    } else if (modCount > 1) {
      fail('multi-modifier bare bindings not supported. Add a base key (e.g. "ctrl+alt+x").')
    } else {
      error = error || `Invalid hotkey "${hotkeyStr}" (missing base key)`
    }
  }

  return { combo, type: isUp ? 'keyup' : 'keydown', raw: hotkeyStr, error }
}

/**
 * Parse a hotkey string into modifier flags plus a `key` (normalized
 * `KeyboardEvent.key`), a `code` (`KeyboardEvent.code`) or a bare modifier.
 * `mod` resolves for `opts.platform` (default: this machine). Throws on
 * strings the router can't bind.
 *
 * @param {string} hotkeyStr
 * @param {{ platform?: 'mac' | 'windows' | 'linux' | 'chromeos' | null }} [opts]
 * @returns {{
 *   combo: { ctrl: boolean, shift: boolean, alt: boolean, meta: boolean, key: string | null, code: string | null, bareModifier: 'ctrl' | 'shift' | 'alt' | 'meta' | null },
 *   type: 'keydown' | 'keyup',
 *   raw: string
 * }}
 */
export function parseHotkey(hotkeyStr, opts) {
  const { combo, type, raw, error } = readHotkey(hotkeyStr, opts)
  if (error) throw new Error(error)
  return { combo, type, raw }
}

// --- canonical lookup names (reservation + site tables) ----------------------

// Punctuation typed as `event.key` maps to the names the data tables use for
// `code:` values, so `meta+shift+/` and `meta+shift+code:Slash` find the same
// row. `+` is Shift+= on most layouts, and browsers treat Ctrl++ as Ctrl+=
// (zoom in), so it looks up as `equal`.
const PUNCT_NAMES = {
  '.': 'period', ',': 'comma', ';': 'semicolon', "'": 'quote', '/': 'slash',
  '\\': 'backslash', '[': 'bracketleft', ']': 'bracketright', '-': 'minus',
  '=': 'equal', '`': 'backquote', ' ': 'space', '+': 'equal',
}

/** `KeyA` -> `a`, `Digit1`/`Numpad1` -> `1`, `ArrowLeft` -> `arrowleft`. */
export function codeToBase(code) {
  if (!code) return null
  const letter = /^Key([A-Za-z])$/.exec(code)
  if (letter) return letter[1].toLowerCase()
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(code)
  if (digit) return digit[1]
  return code.toLowerCase()
}

/** `'.'` -> `period`, `'Esc'` -> `escape`, `'K'` -> `k`. */
export function keyToBase(key) {
  if (key == null || key === '') return null
  if (ownValue(PUNCT_NAMES, key)) return ownValue(PUNCT_NAMES, key)
  const k = normalizeKey(key)
  return ownValue(PUNCT_NAMES, k) || k || null
}

/**
 * The canonical lookup key for a parsed combo: modifiers in the order ctrl,
 * meta, alt, shift, then the base name (`ctrl+shift+period`). Null for a bare
 * modifier or no key.
 *
 * @param {{ ctrl?: boolean, meta?: boolean, alt?: boolean, shift?: boolean, key?: string | null, code?: string | null, bareModifier?: string | null } | null} combo
 * @returns {string | null}
 */
export function lookupKey(combo) {
  if (!combo || combo.bareModifier) return null
  const base = combo.code ? codeToBase(combo.code) : keyToBase(combo.key)
  if (!base) return null
  const parts = []
  if (combo.ctrl) parts.push('ctrl')
  if (combo.meta) parts.push('meta')
  if (combo.alt) parts.push('alt')
  if (combo.shift) parts.push('shift')
  parts.push(base)
  return parts.join('+')
}
