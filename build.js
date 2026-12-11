// build.js
//
// Production build script for hotkey-router.
//
// Outputs:
//  - private shared modules: parse, platform, lookup, shifted-punctuation
//  - dist/core.js                (ESM, readable, sourcemap; does nothing at import)
//  - dist/hotkey-router.js       (ESM, readable, sourcemap; imports ./core.js)
//  - dist/hotkey-router.min.js   (ESM, minified for CDN; one file, core inlined)
//  - dist/hotkey-router.cjs      (CommonJS for require() consumers; one file)
//  - the other entries: reservations, sites, format, validate, testing, dev, auto
//
// Notes:
//  - Data JSON is inlined. ESM package entries share the parser and its
//    helpers; the standalone CDN and CommonJS bundles inline them.
//  - We target modern environments (ES2020).
//  - dist/ is fully recreated on every build to avoid stale artifacts.

import { build } from 'esbuild'
import { rmSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import buildSiteHotkeys from './scripts/build-site-hotkeys.cjs'

buildSiteHotkeys({ check: true })

// --- Read package metadata (robust across Node versions) ---
const pkg = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8')
)

const banner = {
  // Keep banner short so it doesn’t bloat minified output.
  js: `// hotkey-router v${pkg.version} | ${pkg.license}\n`,
}

// --- Clean dist directory ---
// Remove previous build output to prevent stale files.
rmSync('dist', { recursive: true, force: true })
mkdirSync('dist')

const common = {
  bundle: true,
  target: 'es2020',
  loader: { '.json': 'json' },
}

function reservationRows(table) {
  if (typeof table === 'string' && table.startsWith('$ref:')) return table
  return Object.fromEntries(Object.entries(table ?? {})
    .filter(([, row]) => row && typeof row === 'object' && 'severity' in row)
    .map(([key, { action, severity }]) => [key, { action, severity }]))
}

// Bundle only the fields used by lookups and warnings. The raw JSON export
// still serves the full source, including its research notes and citations.
const reservationRuntimeData = {
  name: 'reservation-runtime-data',
  setup(build) {
    build.onLoad({ filter: /[\\/]browser-hotkeys\.json$/ }, ({ path }) => {
      const { version: { generated, schema }, platforms } = JSON.parse(readFileSync(path, 'utf8'))
      const runtimePlatforms = Object.fromEntries(Object.entries(platforms).map(([name, { browsers, system }]) => {
        const runtimeBrowsers = Object.fromEntries(Object.entries(browsers ?? {})
          .map(([browser, table]) => [browser, reservationRows(table)]))
        return [name, { browsers: runtimeBrowsers, system: reservationRows(system) }]
      }))
      return {
        contents: JSON.stringify({ version: { generated, schema }, platforms: runtimePlatforms }),
        loader: 'json',
      }
    })
  },
}

// --- Shared parser and helpers (private ESM) ---
const shared = ['./parse.js', './platform.js', './lookup.js', './shifted-punctuation.js']
await build({
  ...common,
  bundle: false,
  entryPoints: shared,
  outdir: 'dist',
  format: 'esm',
  sourcemap: true,
  banner,
})

// --- Core (ESM, readable + sourcemap) ---
// `import { createRouter } from 'hotkey-router/core'`. No router, no
// listeners, no reservation data.
await build({
  ...common,
  entryPoints: ['core.js'],
  outfile: 'dist/core.js',
  format: 'esm',
  sourcemap: true,
  external: shared,
  banner,
})

// --- Main entry: ESM (readable + sourcemap) ---
// The core plus a default router started on window. Imports dist/core.js
// instead of inlining it, so an app that also imports hotkey-router/core
// bundles one copy (checked below).
await build({
  ...common,
  entryPoints: ['hotkey-router.js'],
  outfile: 'dist/hotkey-router.js',
  format: 'esm',
  sourcemap: true,
  external: ['./core.js'],
  banner,
})

// --- Main entry: ESM (minified, one file for CDN) ---
await build({
  ...common,
  entryPoints: ['hotkey-router.js'],
  outfile: 'dist/hotkey-router.min.js',
  format: 'esm',
  minify: true,
  banner,
})

// --- Main entry: CommonJS (one file) ---
await build({
  ...common,
  entryPoints: ['hotkey-router.js'],
  outfile: 'dist/hotkey-router.cjs',
  format: 'cjs',
  sourcemap: true,
  banner,
})

// --- Reservations module (ESM) ---
// Reservation lookup with the runtime JSON inlined.
await build({
  ...common,
  entryPoints: ['reservations.js'],
  outfile: 'dist/reservations.js',
  format: 'esm',
  sourcemap: true,
  external: shared,
  plugins: [reservationRuntimeData],
  banner,
})

// --- Sites module (ESM) ---
// `import { siteAware, lookupSiteConflicts } from 'hotkey-router/sites'`.
// Website shortcut table inlined; no core import.
await build({
  ...common,
  entryPoints: ['sites.js'],
  outfile: 'dist/sites.js',
  format: 'esm',
  sourcemap: true,
  external: shared,
  banner,
})

// --- Format module (ESM) ---
// `import { formatCombo, comboTokens } from 'hotkey-router/format'`. No data
// tables; imports the shared parser without importing the router.
await build({
  ...common,
  entryPoints: ['format.js'],
  outfile: 'dist/format.js',
  format: 'esm',
  sourcemap: true,
  external: shared,
  banner,
})

// --- Validate module (ESM) ---
// `import { validateCombo } from 'hotkey-router/validate'`, for key recorders.
// Imports dist/reservations.js, dist/sites.js and dist/format.js instead of
// inlining them, so an app that also imports those subpaths bundles one copy
// of each table, not two.
await build({
  ...common,
  entryPoints: ['validate.js'],
  outfile: 'dist/validate.js',
  format: 'esm',
  sourcemap: true,
  external: ['./reservations.js', './sites.js', './format.js', ...shared],
  banner,
})

// --- Testing module (ESM) ---
// Builds synthetic events and hands them to the caller's router.
await build({
  ...common,
  entryPoints: ['testing.js'],
  outfile: 'dist/testing.js',
  format: 'esm',
  sourcemap: true,
  external: shared,
  banner,
})

// --- Development warnings (ESM) ---
// Share the reservation table with other entries and leave the router up to callers.
await build({
  ...common,
  entryPoints: ['dev.js'],
  outfile: 'dist/dev.js',
  format: 'esm',
  sourcemap: true,
  external: ['./reservations.js', ...shared],
  banner,
})

// --- Auto entry (ESM) ---
// Same default export as hotkey-router, with development warnings pre-installed.
// Imports dist/hotkey-router.js and dist/dev.js instead of inlining
// them, so an app that imports both `hotkey-router` and `hotkey-router/auto`
// gets one router (one registry, one set of listeners), and the warnings
// cover bindings made through either import.
await build({
  ...common,
  entryPoints: ['auto.js'],
  outfile: 'dist/auto.js',
  format: 'esm',
  sourcemap: true,
  external: ['./hotkey-router.js', './dev.js'],
  banner,
})

// --- Auto entry (minified, for CDN) ---
// Standalone: inlines the core and the runtime table for a single <script> tag.
// It is its own router, so don't mix it with other hotkey-router imports.
await build({
  ...common,
  entryPoints: ['auto.js'],
  outfile: 'dist/auto.min.js',
  format: 'esm',
  minify: true,
  plugins: [reservationRuntimeData],
  banner,
})

// --- Tree-shaking check ---
// Bundle a bare import of each entry through package.json, as an app's
// bundler would. The main entry and `auto` attach listeners (and `auto` installs
// warnings) at import, so they must survive; the others have no side
// effects and must drop out. Guards the `sideEffects` list.
const bareImport = async (spec) => {
  const out = await build({
    stdin: { contents: `import '${spec}'`, resolveDir: '.' },
    bundle: true,
    write: false,
    format: 'esm',
    logLevel: 'silent',
  })
  return out.outputFiles[0].text.trim().length
}
for (const spec of ['hotkey-router', 'hotkey-router/auto']) {
  if (!(await bareImport(spec))) throw new Error(`build: \`import '${spec}'\` was tree-shaken away; check "sideEffects" in package.json`)
}
for (const spec of ['hotkey-router/core', 'hotkey-router/reservations', 'hotkey-router/sites', 'hotkey-router/format', 'hotkey-router/validate', 'hotkey-router/testing', 'hotkey-router/dev']) {
  if (await bareImport(spec)) throw new Error(`build: \`import '${spec}'\` kept code; it should have no side effects`)
}

// --- One router check ---
// `hotkey-router` and `hotkey-router/auto` must give the same router, or an
// app importing both gets two registries, two sets of window listeners, and
// no reservation warnings for bindings made through the plain import.
const main = await import('./dist/hotkey-router.js')
const auto = (await import('./dist/auto.js')).default
if (main.default !== auto) throw new Error('build: dist/auto.js has its own copy of the router; it must import ./hotkey-router.js')

// --- One implementation check ---
// dist/hotkey-router.js must import dist/core.js, not inline it, so an app
// that imports both `hotkey-router` and `hotkey-router/core` bundles one copy.
const coreEntry = await import('./dist/core.js')
if (main.createRouter !== coreEntry.createRouter) {
  throw new Error('build: dist/hotkey-router.js has its own copy of the core; it must import ./core.js')
}
if ('default' in coreEntry) throw new Error('build: dist/core.js must not have a default export (no ready router)')

// The public entries must use the private parser module in the package build.
const parserEntry = await import('./dist/parse.js')
const reservationsEntry = await import('./dist/reservations.js')
if (coreEntry.parseHotkey !== parserEntry.parseHotkey || reservationsEntry.lookupKeyFromCombo !== parserEntry.lookupKey) {
  throw new Error('build: dist/core.js and dist/reservations.js must share dist/parse.js')
}
if (coreEntry.detectPlatform !== reservationsEntry.detectPlatform) {
  throw new Error('build: dist/core.js and dist/reservations.js must share dist/platform.js')
}

// --- Size budget ---
// Cap the minified standalone core, including the default router and named
// exports. The 0.6.0 lean-core build measured 9,691 bytes.
const SIZE_BUDGET = 10_000
const coreSize = statSync('dist/hotkey-router.min.js').size
if (coreSize > SIZE_BUDGET) {
  throw new Error(`build: dist/hotkey-router.min.js is ${coreSize} B, over the ${SIZE_BUDGET} B budget`)
}

// --- Bundle size report ---
const report = (file) => {
  const raw = readFileSync(file)
  const gz = gzipSync(raw)
  return `${file}: ${raw.length} B raw, ${gz.length} B gzip`
}

console.log('✓ Built dist/')
for (const entry of shared) console.log('  ' + report(`dist/${entry.slice(2)}`))
console.log('  ' + report('dist/core.js'))
console.log('  ' + report('dist/hotkey-router.js'))
console.log('  ' + report('dist/hotkey-router.min.js'))
console.log('  ' + report('dist/hotkey-router.cjs'))
console.log('  ' + report('dist/reservations.js'))
console.log('  ' + report('dist/sites.js'))
console.log('  ' + report('dist/format.js'))
console.log('  ' + report('dist/validate.js'))
console.log('  ' + report('dist/testing.js'))
console.log('  ' + report('dist/dev.js'))
console.log('  ' + report('dist/auto.js'))
console.log('  ' + report('dist/auto.min.js'))

// --- Data age ---
// The shortcut tables are checked by hand and age silently. Warn when one is
// over six months old (npm run data:age for the details); never fail the build.
const { staleWarnings } = await import('./scripts/data-age.mjs')
for (const warning of staleWarnings()) console.warn(`  warning: ${warning}`)
