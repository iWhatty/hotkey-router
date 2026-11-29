# Reservation warnings

`hotkey-router/reservations` provides lookup data for keys reserved by the
browser or operating system. `hotkey-router/dev` uses it to warn when you
bind one of those keys. `hotkey-router/auto` installs the development
warnings on the default router.

The lookup is about 22.2 KB minified (~4.4 KB gzipped), mostly the table from
[`data/browser-hotkeys.json`](https://github.com/iWhatty/hotkey-router/blob/main/data/browser-hotkeys.json).
Load it in development builds, a settings page or a key picker, not on every
page in production, unless you need `lookupReservation` at runtime.

## Turning warnings on

`hotkey-router/auto` is the default router (the same object as
`hotkey-router`) with reservation and shifted-punctuation warnings installed.

```js
import hotkeys from 'hotkey-router/auto'

hotkeys.bind('meta+shift+f', toggleFullscreen)
// Firefox on macOS:
// [hotkey-router] "meta+shift+f" (meta+shift+f) reserved by firefox on macOS: "Toggle fullscreen" [conditional] — may be intercepted depending on browser state or settings.
```

Or install them yourself, on the default router or on any router from
`createRouter()`:

```js
import hotkeys from 'hotkey-router'
import { installDevWarnings } from 'hotkey-router/dev'

const uninstall = installDevWarnings(hotkeys)
```

`installDevWarnings(router, options?)` subscribes to the router's `onBind`
hook for future binds and returns an `uninstall()` function. Each install
covers the router you pass. For reservation warnings alone, use
`installReservationWarnings(router, options?)` from the same entry. Both
installers allow the binding to register when a warning fires.

The CDN file `dist/auto.min.js` is a standalone build with its own copy of
the router. Don't mix it with other hotkey-router imports on the same page.

To keep warnings out of production, define `__DEV__` as a build-time constant
in your bundler and call `installDevWarnings(hotkeys)` inside `if (__DEV__)`.
A bundler that removes the dead branch and tree-shakes unused imports can
drop `/dev` and its table from the production bundle.

### Options

| Option | Default | What it does |
| --- | --- | --- |
| `platform` | `detectPlatform()` | `'mac'`, `'windows'` or `'linux'` |
| `browser` | `detectBrowser()` | `'chrome'`, `'edge'`, `'firefox'` or `'safari'` |
| `console` | global `console` | any object with `warn` and `info`, e.g. for tests |

Reservation checks require a platform and browser. Pass `null` for either to
skip reservation checks. Shifted-punctuation hints work without detection.

```js
// Tests, SSR previews, or checking another machine's keys
installDevWarnings(hotkeys, { platform: 'mac', browser: 'firefox' })
```

### Per binding

```js
hotkeys.bind('meta+shift+f', toggleFullscreen, null, { warnOnReserved: false })
```

`warnOnReserved: false` still allows shifted-punctuation hints.

## Severities

Each row in the table has a severity. The first three mean the page never
gets the key; the rest are soft.

| Severity | Logged with | Meaning |
| --- | --- | --- |
| `hard` | `warn` | The browser takes the key before the page sees a keydown. Won't fire. |
| `os` | `warn` | The operating system takes the key, before any app. Won't fire. |
| `menu-activation` | `warn` | Alt+letter opens the browser's menu bar (Windows, Linux). |
| `conditional` | `info` | Whether the key reaches the page depends on browser state or settings. |
| `preventable` | `warn`, or `info` with `preventDefault: true` | The browser's shortcut, but the page sees it first: `preventDefault: true` keeps the browser out; without it, both act. |
| `find-bar-only` | `info` | Reserved only while the browser's find bar has focus. |
| `compose` | `info` | macOS Option+letter types a character in text fields. |
| `system-text` | `info` | macOS Ctrl+letter text-cursor keys inside text fields. |
| `devtools-open` | `info` | Only while DevTools is open. |

Firefox 161 on macOS keeps separate legacy Cmd+Shift+F bindings for entering
and exiting fullscreen. Firefox marks the exit binding as reserved. On macOS
15.7.4, the key reached WebRadar in a focused, windowed tab.
[Firefox 161 source](https://github.com/mozilla-firefox/firefox/blob/FIREFOX_161_0_RELEASE/browser/base/content/browser-sets.inc.xhtml#L245-L251) ·
[Native QA](https://github.com/iWhatty/fps-devtools-js/pull/6)

The warning text says what will happen: `will not fire` (hard tiers),
`fires, and the browser acts too; bind with preventDefault: true` or
`fires first; preventDefault keeps the browser out` (preventable),
`may be intercepted depending on browser state or settings` (conditional), or
`fires in normal browsing` (other soft tiers).

For custom logging, `/dev` exports
`formatReservationWarning(reservation, hotkey, bindOptions?)` and
`emitReservationWarning(reservation, hotkey, console?, bindOptions?)`. In
0.6.0 both functions and `installReservationWarnings` moved from
`hotkey-router/reservations` to `hotkey-router/dev`.

## Looking keys up yourself

For a cheatsheet that flags conflicts, or a key picker that checks a key at
runtime:

```js
import { parseHotkey } from 'hotkey-router'
import { lookupReservation } from 'hotkey-router/reservations'

const { combo } = parseHotkey('meta+shift+f')
lookupReservation(combo, { platform: 'mac', browser: 'firefox' })
// { source: 'browser', platform: 'mac', browser: 'firefox',
//   lookupKey: 'meta+shift+f', action: 'Toggle fullscreen', severity: 'conditional' }
```

`lookupReservation(combo, { platform, browser })` takes a parsed combo (the
`combo` from `parseHotkey`, or the one an `onBind` hook receives) and returns
the browser's row, else the system's row, else `null`. It also returns `null`
without a `platform`. Without a `browser` it checks the system rows only.
`mod` is resolved when the hotkey is parsed, so pass the same platform to
`parseHotkey` when you check another machine's keys.

Everything `hotkey-router/reservations` exports:

| Export | What it is |
| --- | --- |
| `lookupReservation(combo, { platform, browser })` | The reservation for a combo, or `null`. |
| `lookupKeyFromCombo(combo)` | The table's key for a combo: `ctrl+meta+alt+shift+base`, e.g. `ctrl+shift+period`. |
| `severityIsHard(severity)` / `severityIsSoft(severity)` | Which group a severity is in. |
| `detectPlatform(navigator?, { chromeos? })` / `detectBrowser(navigator?)` | The detectors the module uses. |
| `HOTKEY_DATA`, `SCHEMA_VERSION`, `DATA_GENERATED` | The bundled lookup table, its schema version and its date. |

`HOTKEY_DATA` includes shortcut actions, severity codes, table references,
`version.schema`, and `version.generated`. Import
`hotkey-router/data/browser-hotkeys.json` for the full research data,
including source URLs, comments, and severity descriptions.

## Caveats

- The table has default keybindings only. Users who remap shortcuts (Edge's
  settings, Firefox add-ons, the OS) may differ.
- Platforms: `mac` (Chrome, Firefox, Safari), `windows` and `linux` (Chrome,
  Edge, Firefox). Linux shares the Windows browser rows; its system rows are
  GNOME's. KDE and XFCE aren't catalogued. Edge on macOS has no rows of its
  own, so only the macOS system rows apply there.
- Keyboard layouts change which physical key types a given letter. The
  lookup reads both `key` and `code:` bindings (`mod+shift+/` and
  `mod+shift+code:Slash` find the same row), but a shifted character such as
  `?` depends on the layout: bind the physical key.
- macOS menu shortcuts every app gets from the system (Cmd+Shift+/ for Help
  search, Cmd+H, Cmd+Option+H, Cmd+M, Cmd+Q, Cmd+`) are in the mac `system`
  rows.

## How the table is checked

The rows are read from the browser and OS vendors' help pages (listed in
`version.sources` of the JSON) and reviewed by hand twice a year; see
[docs/data-review.md](https://github.com/iWhatty/hotkey-router/blob/main/docs/data-review.md).
`npm run data:age` and `node build.js` warn once the table is older than six
months.

Help pages don't say whether a page can win a key, so the Windows
Ctrl+letter rows were checked with real key presses on 2026-10-29: an
AutoHotkey script (`scripts/key-check-reserved.ahk`) pressed every
Ctrl+letter in Chrome, Edge and Firefox on Windows 10 against a page that
binds them all with `preventDefault: true`, and recorded whether the page
got the keydown and whether the browser acted anyway. Every Ctrl+letter in
the table reached the page first and the binding kept the browser out,
except Ctrl+T, Ctrl+N and Ctrl+W, which the page never sees. Those three
stay `hard`; the rest are `preventable`. Linux uses the same browser rows,
but wasn't checked with real keys. Synthetic keys (Playwright) can't answer
this question, because they skip the browser's own shortcut handling.

- Method and summary:
  [docs/notes/2026-10-29-reserved-keys-windows.md](https://github.com/iWhatty/hotkey-router/blob/main/docs/notes/2026-10-29-reserved-keys-windows.md)
- Raw results per browser and key:
  [docs/notes/key-check-reserved-2026-10-29.md](https://github.com/iWhatty/hotkey-router/blob/main/docs/notes/key-check-reserved-2026-10-29.md)
