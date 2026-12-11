# Maintainability sprint

Opened 2026-12-10. The review used hotkey-router main at `b452433` and static-web-watt3d main at `0b89ad7`.

| Order | Task | Review outcome |
| --- | --- | --- |
| 1 | [Router lifecycle](../tasks/router-lifecycle.md) | Failed registration leaves no live bindings, and guards cannot fire stale candidates. |
| 2 | [Shortcut input and test fidelity](../tasks/shortcut-input.md) | Invalid chords fail clearly, and physical synthetic keypresses model the shifted US key. |
| 3 | [Shortcut data contracts](../tasks/shortcut-data.md) | Site inspection cannot mutate routing, OS validation is independent, and generated output drift fails the build. |
| 4 | [Packed API and CI](../tasks/packed-api.md) | Local checks exercise the packed ESM and CommonJS contracts. The GitHub workflow is kept disabled. |
| 5 | [Downstream rollout recovery](../tasks/rollout-recovery.md) | Retrying an interrupted rollout is safe, and an earlier exact release can finish after npm latest moves. |

Keep the side-effect-free `/core`, per-router state, the shared parser, and the optional data and testing entries. The baseline was 317 unit tests and a 9,691-byte standalone core. The 10,000-byte budget remains the build gate.

The hotkey-router and static-web-watt3d branches are independent. Integrate hotkey-router tasks before running its combined unit, build, declaration, and packed checks. Keep Chrome and Edge release checks on the guarded native harness. Complete the host task with focused rollout fixtures and the repository verification checks.

## Verification on 2026-12-10

- Hotkey-router passed release verification at `b14f0ec`. All 341 unit
  tests and 24 native browser tests passed. The packed runtime passed on
  Node 18.20.8 and 24.20.0, strict ESM and CommonJS type consumers compiled,
  and the standalone bundle measured 9,858 bytes.
- The host rollout and scanner tests passed at `65e7b3d`, along with the
  docs checks. The interrupted-PR fixture used a local Git remote and
  simulated GitHub commands so it could assert reuse of the exact pushed
  commit. [Host rollout commit](https://github.com/iWhatty/static-web-watt3d/commit/65e7b3d1f19c1a819b0b7b42b4830b800566968e)
