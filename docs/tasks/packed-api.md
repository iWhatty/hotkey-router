# Packed API and CI

**Priority** Release verification. **Scope** Root package declarations, packed smoke tests, and local CI.

Give the CommonJS root entry declarations that resolve as CommonJS. Exercise ESM imports and a strict `.cts` consumer using `module: node16` from an installed tarball. Run the unit suite, build gates, declaration build, and packed smoke tests locally. Keep the browser-free GitHub workflow disabled as a template.

**Acceptance** The actual tarball passes Node 18 and current Node smoke tests, both TypeScript consumers compile, and the GitHub workflow has the `.disabled` suffix. The operator release command retains guarded Chrome and Edge verification.
