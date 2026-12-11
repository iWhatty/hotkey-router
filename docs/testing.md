# Testing

## Testing your bindings with `trigger()`

`trigger(router, hotkey, options?)` from `hotkey-router/testing` fires the binding a real keypress of
`hotkey` would fire, without a DOM event. It returns `true` if a handler
ran.

```js
import hotkeys from 'hotkey-router'
import { trigger } from 'hotkey-router/testing'

trigger(hotkeys, 'mod+shift+space')
trigger(hotkeys, 'escape', { target: inputElement }) // blocked by the input check
trigger(hotkeys, 'alt up')                           // the suffix fires keyup bindings
trigger(hotkeys, 'alt', { type: 'keyup' })           // or force the type
```

In 0.6.0 the helper moved off the router instance. Replace
`router.trigger(hotkey, options)` with `trigger(router, hotkey, options)`.

What it does:

- A physical chord derives `key` from the US layout and the Shift flag.
  For example, `shift+code:Slash` types `?`. A typed chord keeps its
  normalized key and supplies the corresponding US physical `code` when
  known. It infers a code for a shifted character such as `?` only when
  Shift is specified. `trigger(router, 'ctrl+k')` also fires a
  `ctrl+code:KeyK` binding.
- The same checks apply as for a real keypress: `when`, the input check
  (`ignoreInput` / `allowIn`, using `target`), priority and recency, `once`,
  and `pause()` (a paused router returns `false`).
- The handler gets the synthetic event. Its `preventDefault()` and
  `stopPropagation()` do nothing, `repeat` and `isComposing` are `false`, and
  `getModifierState()` always returns `false`, so the AltGr and IME guards
  never skip a triggered binding.
- For a bare-modifier keyup (`trigger(router, 'alt up')`), the modifier's own flag
  is `false`, as on a real release.
- Capture and bubble phases aren't simulated: every eligible binding
  competes, and one winner fires.

`trigger()` fires only the supplied router's bindings, and it doesn't
check the router's scope: `target` only feeds the input check, so a router
on a dialog still fires for a `target` outside the dialog, where a real
keypress would never reach it.

If you already have a keyboard event, `router.dispatch(event, type)` takes
the same direct route. It uses `'keydown'` or `'keyup'` to select the binding
and returns whether a handler fired.

## The library's own tests

CI runs locally. The GitHub workflow stays at
`.github/workflows/ci.yml.disabled` for possible future use. Before merging,
run the unit suite, production and declaration builds, and packed checks
locally. Run the guarded native browser checks for release verification.

- `npm test`: unit tests in jsdom (vitest). In a checkout that contains git
  worktrees under `.claude/`, keep vitest out of them:
  `npx vitest run --environment jsdom --exclude ".claude/**" --exclude "**/node_modules/**"`.
- `node build.js`: builds `dist/`, checks that the side-effect-free entries
  tree-shake away, that `hotkey-router` and `hotkey-router/auto` share one
  router, that the minified core stays within its 10,000-byte budget, and prints
  each file's size.
- `npm run build:types`: generates the JSDoc declarations and installs the
  CommonJS declaration entry in `dist/types/`.
- `npm run test:package`: after both builds, installs the packed tarball into
  a temporary consumer. It checks runtime exports and strict TypeScript ESM
  and CommonJS consumers. This is the same packed check used by the release
  verifier.
- `npm run test:browser`: builds, then runs `browser-tests/` in the Chrome
  and Edge installed on this machine through `playwright-core`. That covers
  real key events through shadow roots, routers scoped to a dialog, a shadow
  root and an iframe, capture against a page that stops keys, the `'text'`
  mode on real controls, and the built entries as an app bundles them,
  including reservation lookup through the compact table.
  Nothing is downloaded; a browser that isn't installed is skipped.
  `BROWSERS=chrome` runs one. Needs Node 22 or later. Each launch goes
  through `scripts/safe-chromium.mjs` (with its sibling
  `scripts/quiet-window.mjs`), byte-identical copies of the WATT3D fleet's
  seeded-profile helper kept in sync by static-web-watt3d: never edit them
  here.
- `npm run data:age`: how old the browser/OS and website shortcut tables
  are; warns past six months (the build prints the same warning).
  [docs/data-review.md](https://github.com/iWhatty/hotkey-router/blob/main/docs/data-review.md)
  says how to review them.
- `scripts/key-check.ahk` (Windows, AutoHotkey 1.1): real keyboard layouts
  (Russian, Greek, Hebrew, Polish AltGr) in Chrome, Firefox and Edge, with
  results written to `docs/notes/`. See `playground/key-check.html`.
- `scripts/key-check-reserved.ahk` (Windows, AutoHotkey 1.1): whether the
  page or the browser gets each Ctrl+letter, with real key presses; see
  [docs/reservations.md](https://github.com/iWhatty/hotkey-router/blob/main/docs/reservations.md#how-the-table-is-checked).

## Verify a release tarball

From the repo root, run the verifier with a commit or tag whose package
version has the stable `X.Y.Z` form. Prerelease versions are rejected before
installation or build. The verifier uses the selected commit’s files in a
temporary directory, so local edits stay out of the tarball.

```sh
npm run release:verify -- v0.6.0
```

Use Node 22 or later, Git, `tar`, and installed copies of Chrome and Edge.
The verifier uses the locked development dependencies, builds the package
and declarations once, and runs both browsers through the guarded launcher.
Any skipped browser test fails release verification. A clean consumer
installs the tarball and checks it on the invoking Node runtime and Node
18.20.8. npm provides the pinned Node 18 binary. TypeScript checks use the
fixtures in the selected revision when present. Tags that predate the
fixtures use the legacy ESM declaration and runtime smoke checks.

A successful run saves the verified artifact in `release-artifacts/` and
prints the commit, version, SHA-512 integrity, core size, and publish command
for the repo root. The verifier itself never publishes. When releasing, run
the printed command to publish that tarball and complete the browser approval
from your terminal.

### 0.6.0 rehearsal

On 2026-11-25, the verifier built `v0.6.0` at
`7f3c7f171ea4e227180bc27292fda7652897e3f9`. All 314 tagged unit tests and
24 browser tests passed, with zero skips. The 9,691-byte standalone core
passed the budget. The packed runtime passed on Node 18.20.8 and 24.20.0,
and the packed declarations passed strict TypeScript checking. The
[mismatched-lockfile regression](../release-verify.test.js) returned a
failure before printing a publish command and preserved the caller’s edits.

The tag rebuild was a rehearsal. Comparing its extracted files with the
original npm upload found only line-ending differences in five source maps.
The rehearsal tarball stayed local.
