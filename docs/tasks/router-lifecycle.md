# Router lifecycle

**Priority** First in the sprint. **Scope** `core.js` and router lifecycle tests.

Plugin registration must prepare every entry before changing the registry, then publish ownership before invoking bind observers. A failed registration leaves no active bindings. Re-entrant registration, removal, or replacement must never transfer ownership of an earlier plugin's bindings to a later one.

During one dispatch, new registrations wait for the next dispatch. Guards may remove candidates or dispatch nested events. Select the winner among surviving candidates, preserve phase and priority rules, and consume `once` bindings before their handlers run.

**Acceptance** Cover a throwing option getter, a same-name registration from `onBind`, removal by a later guard, and nested dispatch of a `once` binding. Existing router tests and the standalone bundle budget pass.
