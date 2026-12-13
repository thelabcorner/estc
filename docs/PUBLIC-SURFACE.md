# ESTC - ExtendScript Toolchain

ESTC turns TypeScript into safe ExtendScript bundles for Adobe Illustrator. It performs host-aware type checking with Types-for-Adobe, ES3 linting for reserved words and modern syntax, deterministic esbuild bundling, bundle-local helper localization, optional ESPACK composition, ESMIN minification, strict post-processing gates, and optional live Illustrator parsing through COM Tool V2.

## Non-Goals

- Persistent mutation of shared host built-ins (Object.defineProperty, Function.prototype.bind, Array.prototype methods)
- Approximation of missing descriptor or live-binding semantics
- Cross-host undo/history APIs (beginUndoGroup, suspendHistory)
- Treating static parse success as proof of runtime behavior
- Publishing to npm (package remains private)
- Vendoring ESPACK, ESMIN, or ESB64 (they are discovered as sibling or installed tools)
- Generic cross-host automation (live verification is Windows + Illustrator only)
- Polyfilling arbitrary missing host APIs (explicit project prelude or compatibilityTransforms only)
- Workspace audit mutating or rebuilding audited projects (report-first only)

## Installation and Commands

```bash
npm ci
node bin/estc.mjs doctor
node bin/estc.mjs check tests/fixtures/good.jsx
node bin/estc.mjs build --config extendscript.config.mjs
```

Common commands:

- `doctor` — reports toolchain, types, integrations, and config status
- `check FILE...` — static gate (conservative ES3 by default; `--raw` for E4X/ExtendScript sources)
- `lint-ts FILE...` — TypeScript AST lint for ES3 reserved identifiers, object keys, and exports
- `audit-types` — verifies pinned Adobe declaration reference and parity with Types-for-Adobe
- `build` — full pipeline (lint, typecheck, bundle, localize, ESPACK/ESMIN if configured, final gate, optional live parse)
- `audit-workspace` — report on multiple release artifacts using a manifest
- `probe-host` / `probe-reserved` — generate live host evidence (Windows only)
- `--live --launch` — compile-only parse in real Illustrator via COM Tool V2 (non-invoked function expression)

Use `--json` for structured output. Exit code 1 on failure, 2 for unknown command.

## Public API (package exports)

Import from the package root or specific subpaths:

```js
import {
  buildProject,
  checkJsxText,
  loadConfig,
  DEFAULT_CONFIG,
  lintTypeScriptFiles,
  runLiveParse,
  runHostProbe,
  runReservedProbe,
  formatDiagnostics,
  auditTypeSources,
  auditWorkspace,
  // plus composeEspack, minifyWithEsmin, repairExtendScriptSwitches, etc.
} from 'extendscript-toolchain';
```

Full list in src/index.mjs. Internal live helpers (openIllustratorV2, withIllustratorV2) are not exported by the package.

## Configuration (extendscript.config.mjs)

Default values (src/config.mjs):

```js
{
  host: 'illustrator',
  hostTypes: 'Illustrator/2022',
  entry: 'src/index.ts',
  outfile: 'dist/script.jsx',
  target: 'illustrator',
  sourceLint: true,
  typecheck: true,
  normalize: true,
  compatibilityTransforms: ['esbuild'],
  compatibilityShims: [],
  allowedMissingBuiltins: [],
  allowedGlobalPatches: [],
  allowJson: false,
  allowIncludes: false,
  espack: null,
  esmin: null,
  live: false,
  liveLaunch: false
}
```

Paths are resolved relative to the config file. `espack` and `esmin` objects support root, mode, manifests, embeds, profile, deferB64, sharedBase64, keepIntermediate, and other integration options. Prelude and footer accept strings, {file}, or {code} fragments. ESPACK runs before ESMIN. Final gate always re-validates the distributable bytes.

## Error Codes and Diagnostics

Main codes from the static gate (src/check-jsx.mjs):

- ESTC_ES3_PARSE, ESTC_TARGET, ESTC_INCLUDE, ESTC_HASH_STRICT
- ESTC_ARROW, ESTC_TEMPLATE, ESTC_OPTIONAL_CHAIN, ESTC_NULLISH, ESTC_MODULE
- ESTC_MODERN_SYNTAX, ESTC_MODERN_GLOBAL, ESTC_FOREIGN_GLOBAL, ESTC_TIMER_GLOBAL
- ESTC_MISSING_BUILTIN, ESTC_JSON, ESTC_STRICT, ESTC_GLOBAL_PATCH
- ESTC_ES3_RESERVED_PROPERTY, ESTC_ES3_RESERVED_DOT_PROPERTY
- ESTC_PARSEINT_RADIX, ESTC_BOOLEAN_OBJECT, ESTC_SORT_COMPARATOR
- ESTC_ESBUILD_MODULE_HELPER, ESTC_EMBEDDED_GLOBAL_PATCH

TypeScript errors are reported as TS<numeric>. Workspace audit uses ESTC_WORKSPACE_MISSING and ESTC_WORKSPACE_LIVE_PARSE.

Diagnostics are returned as array of objects with `severity`, `code`, `message`, `file`, `line`, `column`, `hint`. Use `formatDiagnostics()` for readable output.

## Formats and Limits

- **Config**: extendscript.config.mjs (default or .config export)
- **Manifest**: version 1 with artifacts[] (project, label, path, kind, target, etc.)
- **Output JSX**: UTF-8 with optional leading `#target illustrator`, no `use strict`, quoted reserved keys, bracket access for reserved dot properties, repaired switch statements
- **ESPACK sidecar**: written only after all gates pass
- **JSON output**: doctor, audit, probe, and error envelopes

Hard limits:
- Node >= 20
- Spawn buffer 16 MiB
- Eval/runFile default timeout 180 s (+15 s wrapper)
- Lease wait 60 s, TTL 180 s (renew 300 s)
- Runtime startup 15 s, launch discovery 90 s
- Acorn ecmaVersion 3, allowReserved false
- esbuild ES5 IIFE with localized helpers only
- UglifyJS run with extendscript:true, quote_keys:true, ascii_only:true, no compression/mangling

ESPACK and ESMIN are discovered from root, env var, npm package, or sibling directory. Live parsing requires Windows + running or launchable Illustrator and uses COM Tool V2 for target identity and leasing.

## Unreleased changes

A live-test command and additional scripts and exports are in progress. They are not part of the released contract.