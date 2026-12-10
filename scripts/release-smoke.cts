import lib = require('hotkey-router')
import { createRouter } from 'hotkey-router'
import type { Router } from 'hotkey-router'

const runtime: typeof import('hotkey-router', { with: { 'resolution-mode': 'import' } }) = lib
const singleton: Router = lib.default
const router: Router = createRouter()
const key: string = runtime.parseHotkey('ctrl+k').raw
singleton.bind(key, () => {})
router.destroy()
