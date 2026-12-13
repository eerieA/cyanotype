# Deferred features

Features considered and left for later, with what each would take. A feature listed
here is not a commitment to build it.

## Playground

- **A code editor in place of the textarea.** CodeMirror 6 would add syntax
  highlighting and a lint gutter fed by the same diagnostics the list below the
  editor shows. The rest of the page does not depend on which editor it uses
  (`architecture.md` §4, The playground).
- **Autocomplete and hover docs**, generated from the registry, which already holds
  each type's props and documentation (`src/components/registry.js`).
