import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, it } from 'vitest'

it('rejects same-date source edits without touching either generated file', () => {
  const repo = mkdtempSync(join(tmpdir(), 'hotkey-sites-'))
  const script = 'scripts/build-site-hotkeys.cjs'
  const source = 'data/site-hotkeys.json'
  const generated = ['data/site-hotkeys.runtime.json', 'docs/site-hotkeys.md']
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { cwd: repo, encoding: 'utf8' })
  try {
    for (const file of [script, source, ...generated]) {
      mkdirSync(join(repo, dirname(file)), { recursive: true })
      copyFileSync(new URL(file, import.meta.url), join(repo, file))
    }
    expect(run('--check').status).toBe(0)

    const before = generated.map((file) => readFileSync(join(repo, file), 'utf8'))
    const data = JSON.parse(readFileSync(join(repo, source), 'utf8'))
    data.sites.find((site) => site.shortcuts.length).shortcuts[0].action += ' (updated)'
    writeFileSync(join(repo, source), JSON.stringify(data))

    const stale = run('--check')
    expect(stale.status).toBe(1)
    for (const [index, file] of generated.entries()) {
      expect(stale.stderr).toContain(file)
      expect(readFileSync(join(repo, file), 'utf8')).toBe(before[index])
    }
    expect(run().status).toBe(0)
    expect(run('--check').status).toBe(0)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})
