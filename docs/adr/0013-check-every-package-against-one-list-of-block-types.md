# Check every package against one list of Block types

Core's list of Block types is a type, `BlockType`, and a `Block` is typed by its type, so its `props` are that type's. The renderer and the editor are checked against it, so a type core adds and either of them doesn't handle fails to compile (#216).

Before, a Block's `type` was any string and its `props` any object. The renderer's `switch` repeated core's list, cast each Block's props to its type's, and threw for a type it didn't know, so a missing type showed only when an email exported. The editor's part of a Block type was in five places: whether it has text, what it draws, its icon, its text schema and whether it can be bold, and a CSS selector listing the types that get a Block's padding. A type it didn't know drew nothing on the canvas, where the renderer threw. The editor also cast a Block's text, and an Image's props, because it didn't use core's props type.

## How

- Core's `BLOCKS` is the one list. `BlockType` is its types, and `Block` has one shape for each, with that type's props, as its schema checks them. Both are exported, and `BLOCK_TYPES` gives each `type` as a `BlockType`.
- Core casts where it checks: when an email loads, as the variant schema doesn't tie each Block's props to its type, and when a Command inserts a Block with its type's defaults.
- The renderer's `switch` takes each Block's props as its type's, with no cast. Its `default` gives the Block to a `never`, so a type left out fails to compile, and still throws, though core's check means it's never reached.
- The editor's part of each type is the table `BLOCK_VIEWS` in `block-types.ts`, typed by `BlockType`: its icon, and either how its text is edited, with its own text schema and whether it can be bold, or what it draws on the canvas. Whether a Block has text comes from the table. A Block's padding is the class `padded-block`, which what it draws gives itself.
- A `Command` still takes `blockType` as a string, as a host can send anything, and core refuses an unknown one with `unknownBlockType`.

## Alternatives

- **Keep `Block` loose, and give the editor and renderer a typed Block of their own.** Hosts would see no change, but each package would cast every Block it reads, and a host's starter email would still not be checked.
- **A table in the renderer too.** TypeScript can't call one entry of a table for a Block of any type without a cast or a helper that hides one. A `switch` on the type narrows the Block itself.

## Consequences

- A new Block type is added to core's `BLOCKS`, and the compiler then names each place in the renderer and the editor that needs it.
- A host's email written in TypeScript as a `BlocksDocument` is checked against each type's props. One written without that type, whose `type` is then a `string`, no longer type-checks as a `Block`.
- What the editor shows and the exported HTML don't change.

## Amendment, 2026-11-28

This ADR says that a type core adds and the renderer or the editor doesn't handle fails to compile. That holds for the renderer's `blockMjml` and `blockToText`, whose `switch` ends in a `never`, and for the editor's `BLOCK_VIEWS`, which is typed by `BlockType`. It doesn't hold for every place that decides by type. `isLeftOut`, `ownPadding`, core's `paddingFallback`, the editor's `REACHES` and `OWN_KEYS` and the clipboard's `htmlOf` test the type as a string and have a default, which a new type falls into with no error. Their defaults are the right ones for a type that needs nothing special, so a new Block type is also checked against each of them by hand. The decision to have one list stands.

## Amendment, 2026-12-02

`Command`'s `insertBlock` and `insertBlockInNewRow` take `blockType: BlockType`, and `NewBlock.type` is `BlockType`, so TypeScript callers catch misspelled Block types at compile time instead of waiting for `unknownBlockType`. The runtime `commandSchema` keeps `v.string()` for those fields and looks up the definition in `blockDefinitions`, so JavaScript and JSON callers still receive `unknownBlockType` rather than `invalidCommand`.

## Amendment, 2026-12-04

The 2026-11-28 amendment named `isLeftOut` (removed in `#406`, as `blockMjml`'s exhaustive `switch` now returns `""` directly for omitted Blocks) and `OWN_KEYS` (replaced in `#416` by `ownValuesOf` in `packages/editor/src/email-style.ts`). The complete set of places that branch on a Block's `type` with a default—so a new Block type compiles without error and silently takes the default—is:

- `packages/core/src/block-geometry.ts`: `paddingFallback`, `blockBoxFields` (checking `type === "button"`), and `blockBoxStyles` (checking `type === "button"`).
- `packages/renderer/src/to-mjml.ts`: `ownPadding` and `blockPhoneRules` (checking `text` and `image`).
- `packages/renderer/src/check-email.ts`: `lowContrast` (`switch` with `default: return []`), `writtenLinksIn`, `linkTextsOf` (`switch` with `default: return ["", []]`), `shownProps`, `blockProblems` (`switch` with `default`), and `blockLinksIn` (per-Block link collection for unsubscribe checks).
- `packages/editor/src/email-style.ts`: `REACHES` (`block.type` checks per `StyleKey`) and `ownValuesOf` (`switch` with `default: return []`).
- `packages/editor/src/style-panel.ts`: `COLOR_TITLES` (`Partial<Record<Block["type"], StringId>>`) and `calloutCopy`.
- `packages/editor/src/clipboard.ts`: `htmlOf` (`switch` with `default: return []`), `textOf`, and `linksOf`.
- `packages/editor/src/check-fix.ts`: `listPartForProblem`.
- `packages/editor/src/check-mode.ts`: `valuesOf` (checking `block?.type === "button"`) and `problemWords` (checking `block?.type === "video"`).
- `packages/editor/src/bar-sections.ts`: `blockExtras` (`image` / `video` upload extras) and `desktopBlockSection` (`button` phone font-size field and `video` `onApplied`).
- `packages/editor/src/bar-controls.ts`: `openablePopovers` (checking `block.type === "video"` for the phone More play popover).
- `packages/editor/src/bar-control-views.ts`: `renderUploadControl` (checking `block.type === "image"` for "Replace" vs "Upload").
- `packages/editor/src/block-types.ts`: `textBlockLook` (checking `block.type === "heading"` for `headingFontFamily`).
- `packages/editor/src/more-panel.ts`: `renderMoreBody` (checking `block.type === "video"` for the phone play button in More).
- `packages/editor/src/image-uploads.ts`: `srcOf` (checking `video` vs `image`).
- `packages/editor/src/videos.ts`: `propsOf` (checking `block?.type === "video"`).
- `packages/editor/src/mail-quilt.ts`: `setImage` (checking `block.type === "video"` for `thumbnail` vs `src`) and `takesFiles` (checking `block.type === "image"` for file drops).

Exhaustive checks (`blockDefinitions`, `blockMjml`, `blockToText`, `BLOCK_VIEWS`, `CONTROLS`, `PHONE_BAR`) still fail to compile when a type is added to `BLOCKS`; a new Block type must also be checked by hand against the non-exhaustive branches above.
