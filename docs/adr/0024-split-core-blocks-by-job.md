# Split core's Block modules by job

`packages/core/src/blocks.ts` grew to hold Block schemas and field definitions, Email style defaults, render-time geometry for Social and Menu Blocks, Video picture/line/alt rules, and WCAG color luminance in one 1,100-line file. Most changes to one concern touched the rest.

## Decision

Split the unrelated concerns into focused internal modules beneath `blocks.ts`, keeping `BLOCKS` in `blocks.ts` as the single Block type registry (ADR 0013) and avoiding runtime import cycles:

- `color.ts`: WCAG 2.2 `relativeLuminance(red, green, blue)` on normalized sRGB channels and `hexLuminance`.
- `block-look.ts`: shared look constants (`TEXT_LOOK`, `EMAIL_LOOK`, `BUTTON_CORNERS`), `BlockDefinition`, shared alignment/font-size/link/alt field helpers, and `linkColor`.
- `video-block.ts`: `videoBlockSchema`, `videoBlock` (including `playThumbnail: null` reset and Email style line-color fallback), `videoLook`, `videoShown`, `videoLabel`, `videoAlt`, and `playMarkColor`.
- `block-geometry.ts`: `SOCIAL_NETWORKS`, `SOCIAL_LOOK`, `MENU_LOOK`, `socialIcons`, `menuLinks`, `blockPaddingCss`, `blockBoxFields`, and `blockBoxStyles`, sharing `PADDING_SIDES` and `paddingCss` from `box-settings.ts`.
- `blocks.ts`: the remaining Block definitions (`textBlock`, `headingBlock`, `buttonBlock`, `imageBlock`, `dividerBlock`, `spacerBlock`, `socialBlock`, `menuBlock`), the `BLOCKS` registry, `BlockType`, `BlockProps`, `BLOCK_TYPES`, `phoneValueKeys`, `blockChanges`, `validateProps`, `blockStyles`, and `blockSettingsFields`.

`@mailquilt/core/internal` re-exports the helpers (`MAX_CORNERS`, `relativeLuminance`, `videoAlt`, `PhoneValueTarget`, and existing internals) so downstream packages (`@mailquilt/renderer`, `@mailquilt/editor`) share the same limits, defaults, and luminance calculations.

## Consequences

- `blocks.ts` stays focused on Block schemas, `BLOCKS`, and public/internal Block lookups, with no circular runtime dependencies.
- `blockSettingsFields` and `blockBoxFields` resolve Email style defaults in one place in core instead of duplicating fallback computation in the editor.
