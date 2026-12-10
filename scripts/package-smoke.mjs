import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const node = process.execPath
const node18Version = '18.20.8'

export function run(bin, args, cwd, { capture = false, env = process.env } = {}) {
  const result = spawnSync(bin, args, {
    cwd, env, encoding: 'utf8', stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'],
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    if (result.stdout) process.stderr.write(result.stdout)
    throw new Error(`${bin} ${args.join(' ')} failed (${result.signal ?? result.status})`)
  }
  return result.stdout
}

export function npm(args, cwd, options) {
  if (!process.env.npm_execpath) throw new Error('Run package verification via npm run')
  return run(node, [process.env.npm_execpath, ...args], cwd, options)
}

export function verifyTarball(source, scratch, { name, version }, { includeNode18 = false, allowLegacyFixtures = false } = {}) {
  const [pack] = JSON.parse(npm(['pack', '--ignore-scripts', '--json', '--pack-destination', scratch], source, { capture: true }))
  const filename = `${name}-${version}.tgz`
  if (pack?.name !== name || pack.version !== version || pack.filename !== filename) {
    throw new Error('npm pack produced an unexpected package')
  }
  const tarball = join(scratch, filename)
  const bytes = readFileSync(tarball)
  const integrity = `sha512-${createHash('sha512').update(bytes).digest('base64')}`
  if (pack.integrity !== integrity) throw new Error('Tarball integrity differs from the npm pack result')

  const consumer = join(scratch, 'consumer')
  mkdirSync(consumer)
  npm(['install', '--ignore-scripts', '--no-audit', '--no-fund', tarball], consumer)
  for (const file of ['release-smoke.mjs', 'release-smoke.mts']) {
    const from = join(source, 'scripts', file)
    // Older release tags predate the smoke fixtures.
    copyFileSync(allowLegacyFixtures && !existsSync(from) ? new URL(file, import.meta.url) : from, join(consumer, file))
  }
  run(node, ['release-smoke.mjs', version, process.version], consumer)
  if (includeNode18 && process.version !== `v${node18Version}`) {
    npm(['exec', '--yes', `--package=node@${node18Version}`, '--', 'node', 'release-smoke.mjs', version, `v${node18Version}`], consumer)
  }
  const tsc = join(source, 'node_modules/typescript/bin/tsc')
  run(node, [tsc, '--strict', '--noEmit', '--target', 'es2020', '--module', 'nodenext', 'release-smoke.mts'], consumer)
  const cjs = join(source, 'scripts/release-smoke.cts')
  if (!allowLegacyFixtures || existsSync(cjs)) {
    copyFileSync(cjs, join(consumer, 'release-smoke.cts'))
    run(node, [tsc, '--strict', '--noEmit', '--target', 'es2020', '--module', 'node16', 'release-smoke.cts'], consumer)
  }
  console.log('Packed TypeScript declarations passed')
  return { bytes, integrity, filename }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const source = fileURLToPath(new URL('../', import.meta.url))
  const scratch = mkdtempSync(join(tmpdir(), 'hotkey-package-'))
  try {
    const pkg = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8'))
    verifyTarball(source, scratch, pkg)
  } catch (error) {
    console.error(`test:package: ${error.message}`)
    process.exitCode = 1
  } finally {
    rmSync(scratch, { recursive: true, force: true, maxRetries: 3 })
  }
}
