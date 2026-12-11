# Shortcut input and test fidelity

**Priority** Runtime contract. **Scope** `parse.js`, `testing.js`, and their fixtures.

Require complete tokens. Reject empty separators and invalid `code:` syntax anywhere in the chord. Preserve the documented literal plus, AHK prefixes, modifiers, keyup suffix, and typed and physical matching modes.

When `trigger()` receives a physical chord, model the US layout's shifted letters, digits and punctuation. A typed chord still supplies the requested typed key. Share regression fixtures between parser validation, synthetic events, and direct router dispatch.

**Acceptance** Reject `ctrl++x`, `ctrl+k+`, and `ctrl+code:KeyK-junk`. Keep `+`, `ctrl++`, `++` and `^!code:KeyX up` valid. Match `shift+code:Slash` to the real `?` event shape.
