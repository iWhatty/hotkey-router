# Packed API and CI

**Priority** Release verification. **Scope** Root package declarations, packed smoke tests, and hosted checks.

Give the CommonJS root entry declarations that resolve as CommonJS. Exercise ESM imports and a strict `.cts` consumer using `module: node16` from an installed tarball. Configure the browser-free GitHub workflow to run the unit suite, build gates, declaration build, and packed smoke tests on the supported Node floor and current runtime.

**Acceptance** The actual tarball passes Node 18 and current Node smoke tests, both TypeScript consumers compile, and the PR workflow can run without browsers or publish credentials. The operator release command retains guarded Chrome and Edge verification.
