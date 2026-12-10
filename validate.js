// validate.js
// Check a hotkey before an app saves it, e.g. from a "press your keys"
// recorder. Returns plain-language reasons the app can show as they are.
//
//   import { comboFromEvent } from 'hotkey-router'
//   import { validateCombo } from 'hotkey-router/validate'
//
//   const combo = comboFromEvent(e, { useMod: true })   // 'mod+shift+code:Period'
//   const { ok, reasons } = validateCombo(combo, { requirePrimary: true, minModifiers: 2 })
//
// Errors make `ok` false (the combo would not work, or breaks a rule the
// app asked for). Warnings leave `ok` true (it works, with a caveat worth
// telling the user: AltGr on some layouts, sites that use the same keys).
//
// Data: data/browser-hotkeys.json (keys the browser or OS take before the
// page sees them) and data/site-hotkeys.runtime.json (keys popular sites use).

import { ownValue } from './lookup.js'
import { lookupReservation, severityIsHard } from './reservations.js'
import { parseComboString, listSites } from './sites.js'
import { modifierLabel, listModifiers, platformLabel, browserLabel } from './format.js'
import { readHotkey } from './parse.js'
import { shiftedPunctuationHint } from './shifted-punctuation.js'

const ALL_PLATFORMS = ['mac', 'windows', 'linux']
const ALL_BROWSERS = ['chrome', 'firefox', 'edge', 'safari']
// Runtime site rows: [windows, mac, chromeos, action, verified]
const SITE_COL = { windows: 0, mac: 1, linux: 0 }

/**
 * @typedef {{
 *   code: 'invalid' | 'no-key' | 'no-modifier' | 'alt-only' | 'needs-primary' |
 *         'too-few-modifiers' | 'taken' | 'reserved' | 'reserved-soft' |
 *         'altgr' | 'site-conflict' | 'shifted-punctuation',
 *   severity: 'error' | 'warning',
 *   message: string,
 *   platforms?: string[],
 *   details?: object
 * }} ComboReason
 */

/**
 * @param {import('./reservations.js').Reservation} hit
 * @returns {ComboReason}
 */
function reservationReason({ source, platform, browser, action, severity }) {
  const where = source === 'system' ? platformLabel(platform) : `${browserLabel(browser)} on ${platformLabel(platform)}`
  const detail = `${where} uses these keys (${action})`
  if (severityIsHard(severity)) {
    return { code: 'reserved', severity: 'error', message: `${detail}, so a page never sees them.`, platforms: [platform], details: { browser, action } }
  }
  const message = severity === 'preventable'
    ? `${detail} unless the page calls preventDefault, which a binding does with preventDefault: true.`
    : `${where} uses these keys in some situations (${action}).`
  return { code: 'reserved-soft', severity: 'warning', message, platforms: [platform], details: { browser, action, severity } }
}

/**
 * @param {string} combo  hotkey string, e.g. `mod+shift+code:Period`
 * @param {{
 *   platforms?: Array<'mac' | 'windows' | 'linux'>,
 *   browsers?: Array<'chrome' | 'firefox' | 'edge' | 'safari'>,
 *   requirePrimary?: boolean,  // must include Ctrl (Cmd on macOS)
 *   minModifiers?: number,     // default 1
 *   taken?: string[],          // combos the app already uses
 *   sites?: boolean,           // warn about sites that use the keys (default true)
 * }} [opts]
 * @returns {{ ok: boolean, reasons: ComboReason[], lookupKeys: Record<string, string> }}
 */
export function validateCombo(combo, {
  platforms = ALL_PLATFORMS,
  browsers = ALL_BROWSERS,
  requirePrimary = false,
  minModifiers = 1,
  taken = [],
  sites = true,
} = {}) {
  /** @type {ComboReason[]} */
  const reasons = []
  const lookupKeys = {}
  const add = (reason) => {
    const same = reasons.find((r) => r.code === reason.code && r.message === reason.message)
    if (same) {
      for (const p of reason.platforms || []) if (!same.platforms?.includes(p)) same.platforms = [...(same.platforms || []), p]
      return
    }
    reasons.push(reason)
  }

  // Messages that cover several platforms name the modifiers once: in the
  // platform's own words when every platform agrees (all macOS, or none),
  // otherwise PC words plus Cmd.
  const allMac = platforms.every((p) => p === 'mac')
  const noMac = !platforms.includes('mac')
  const anyModifier = allMac
    ? listModifiers(['meta', 'alt', 'ctrl', 'shift'], { platform: 'mac' })
    : noMac
      ? listModifiers(['ctrl', 'alt', 'shift'], { platform: 'windows' })
      : `${['ctrl', 'alt', 'shift'].map((m) => modifierLabel(m, { platform: 'windows' })).join(', ')} or ${modifierLabel('meta', { platform: 'mac' })}`

  if (typeof combo !== 'string' || !combo.trim()) {
    return { ok: false, reasons: [{ code: 'invalid', severity: 'error', message: 'No keys were recorded.' }], lookupKeys }
  }

  // A string the router would refuse (`k+ctrl`, two base keys) can't be
  // bound, whatever else is true of it. The parser's message says why.
  // Modifiers with no key fall through to the friendlier 'no-key'.
  const parsedCombo = readHotkey(combo)
  const { error, combo: read } = parsedCombo
  if (error && (read.key || read.code)) {
    return { ok: false, reasons: [{ code: 'invalid', severity: 'error', message: 'These keys could not be read.', details: { error } }], lookupKeys }
  }

  // Same on every platform: Shift changes `event.key`, so the combo never matches.
  const shifted = shiftedPunctuationHint(combo, parsedCombo)
  if (shifted) {
    add({ code: 'shifted-punctuation', severity: 'error', message: shifted.message, details: { suggestion: shifted.suggestion } })
  }

  const siteRows = sites ? listSites() : []
  for (const platform of platforms) {
    let parsed
    try {
      parsed = parseComboString(combo, platform)
    } catch {
      parsed = null
    }
    if (!parsed) {
      add({ code: 'invalid', severity: 'error', message: 'These keys could not be read.', platforms: [platform] })
      continue
    }
    if (!parsed.base) {
      add({ code: 'no-key', severity: 'error', message: 'Add a key to the modifiers, for example a letter or punctuation key.', platforms: [platform] })
      continue
    }
    const mods = ['ctrl', 'meta', 'alt', 'shift'].filter((m) => parsed[m])
    const key = [...mods, parsed.base].join('+')
    lookupKeys[platform] = key

    if (mods.length === 0) {
      add({ code: 'no-modifier', severity: 'error', message: `Use at least one modifier (${anyModifier}), or the key would fire while typing.`, platforms: [platform] })
    }
    if (platform !== 'mac' && mods.length === 1 && parsed.alt) {
      add({ code: 'alt-only', severity: 'error', message: `${modifierLabel('alt', { platform })} on its own moves focus to the browser menu when released. Add ${listModifiers(['ctrl', 'shift'], { platform })}.`, platforms: [platform] })
    }
    const primary = platform === 'mac' ? parsed.meta : parsed.ctrl
    if (requirePrimary && !primary) {
      add({ code: 'needs-primary', severity: 'error', message: `Include ${modifierLabel('mod', { platform })}.`, platforms: [platform] })
    }
    if (mods.length > 0 && mods.length < minModifiers) {
      add({ code: 'too-few-modifiers', severity: 'error', message: `Use at least ${minModifiers} modifiers together.`, platforms: [platform] })
    }

    for (const other of taken) {
      let otherKey = null
      try {
        const o = parseComboString(other, platform)
        if (o?.base) otherKey = [...['ctrl', 'meta', 'alt', 'shift'].filter((m) => o[m]), o.base].join('+')
      } catch { /* ignore unreadable entries */ }
      if (otherKey === key) {
        add({ code: 'taken', severity: 'error', message: 'These keys are already used for something else here.', platforms: [platform], details: { combo: other } })
      }
    }

    const shape = { ctrl: parsed.ctrl, meta: parsed.meta, alt: parsed.alt, shift: parsed.shift, key: parsed.base, code: null, bareModifier: null }
    const systemHit = lookupReservation(shape, { platform })
    if (systemHit) add(reservationReason(systemHit))
    for (const browser of browsers) {
      if (platform !== 'mac' && browser === 'safari') continue
      const hit = lookupReservation(shape, { platform, browser })
      if (hit?.source === 'browser') add(reservationReason(hit))
    }

    if (platform === 'windows' && parsed.ctrl && parsed.alt && !parsed.meta) {
      add({ code: 'altgr', severity: 'warning', message: `On some keyboard layouts ${modifierLabel('ctrl', { platform })}+${modifierLabel('alt', { platform })} acts as AltGr and types characters; those keystrokes are skipped.`, platforms: [platform] })
    }

    if (sites) {
      const col = ownValue(SITE_COL, platform)
      const names = []
      for (const site of siteRows) {
        if (site.shortcuts.some((row) => row[col] === key)) names.push(site.name)
      }
      if (names.length) {
        add({ code: 'site-conflict', severity: 'warning', message: `Also used by ${names.join(', ')}.`, platforms: [platform], details: { sites: names } })
      }
    }
  }

  return { ok: !reasons.some((r) => r.severity === 'error'), reasons, lookupKeys }
}
