import type * as esm from './hotkey-router.js' with { 'resolution-mode': 'import' }

export type Router = esm.Router
export type HotkeyHandler = esm.HotkeyHandler
export type BindOptions = esm.BindOptions
export type BindOff = esm.BindOff
export type BindEvent = esm.BindEvent
export type HotkeyMap = esm.HotkeyMap

export declare const createRouter: typeof esm.createRouter
export declare const parseHotkey: typeof esm.parseHotkey
export declare const comboFromEvent: typeof esm.comboFromEvent
export declare const detectPlatform: typeof esm.detectPlatform

declare const hotkeys: typeof esm.default
export default hotkeys
