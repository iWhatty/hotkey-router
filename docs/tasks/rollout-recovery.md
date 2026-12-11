# Downstream rollout recovery

**Priority** Release handoff. **Scope** The npm rollout command in static-web-watt3d.

Match the consumer checkout and push destination to the configured canonical repository. If the push succeeds before draft creation fails, a retry must validate the existing branch and run checks against the exact commit it will use. Preserve deduplication for an already-open draft. Complete record mode against the exact published target if npm latest has advanced, while keeping the report's latest-version comparison.

**Acceptance** Fixture tests exercise an interrupted push-to-PR step, an existing draft, an unexpected or moved branch, wrong remote identity, and a valid earlier release after latest has moved. Existing patched gitlink and report checks pass.
