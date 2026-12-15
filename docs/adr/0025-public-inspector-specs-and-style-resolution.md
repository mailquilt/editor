# Public Inspector field specs and typed cascading style resolution

`@mailquilt/core/internal` exposes `blockSettingsFields`, `blockBoxFields`, `rowSettingsFields`, `COLUMN_SETTINGS_FIELDS`, `EMAIL_SETTINGS_FIELDS`, `blockStyles`, `blockBoxStyles`, `rowStyles`, and `columnStyles` for Mailquilt's own packages. Hosts building a custom editor UI on `@mailquilt/core` and `@mailquilt/renderer` should not have to import `@mailquilt/core/internal`, decode internal `labelId` / `invalidMessageId` string keys, or parse raw CSS strings (`"24px"`, `"1px solid #000000"`) back into typed controls.

## Decision

Keep the internal `SettingsField` (`labelId`-based) and CSS-record helpers in `@mailquilt/core/internal` for `@mailquilt/editor` and `@mailquilt/renderer`, and expose a dedicated, stable public layer from `@mailquilt/core`:

1. **`inspector-specs.ts` (`FieldSpec`):**
   - `getBlockFieldSpecs(block, style?)`, `getRowFieldSpecs(row)`, `getColumnFieldSpecs()`, `getEmailFieldSpecs()`, and `getEmailStyleFieldSpecs()`.
   - Every descriptor carries plain English `label` (and optional `description`), `section` (`"content" | "box" | "layout" | "email"`), `supportsPhone` (derived from `phoneValueKeys`), resolved `default`, `disabled`, and control metadata (`type`, `min`, `max`, `unit`, `solidOnly`, `options`, `itemFields`). No internal `labelId` or `invalidMessageId` keys are exposed.
2. **`resolved-styles.ts` (cascading style resolvers):**
   - `resolveBlockStyle(block, options?)`, `resolveRowStyle(row, options?)`, and `resolveColumnStyle(column, options?)`.
   - Resolves the full cascade (Phone override when `device: "phone"` → item props → `EmailStyle` → built-in defaults) into strongly typed structured values (`ResolvedPadding`, `ResolvedBorder`, numeric `fontSize`/`lineHeight`/`borderRadius`/`height`/`thickness`/`width`/`gap`, resolved `color`/`linkColor`/`backgroundColor`, `hidden`) sharing the same single-source constants as `blocks.ts` and `block-look.ts`.

## Consequences

- Custom editors can render complete, schema-accurate Inspector forms and Phone-override badges without coupling to `@mailquilt/core/internal` or `@mailquilt/editor`'s localization dictionary.
- `@mailquilt/editor` continues to use `SettingsField` with `labelId` for localized UI strings, while both surfaces share the exact same underlying field definitions, defaults, and Phone-override rules.
