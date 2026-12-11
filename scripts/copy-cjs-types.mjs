import { copyFileSync } from 'node:fs'

copyFileSync(
  new URL('../types/hotkey-router.d.cts', import.meta.url),
  new URL('../dist/types/hotkey-router.d.cts', import.meta.url),
)
