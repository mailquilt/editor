import type { EmailSettings, EmailStyle } from "./document.js";
import { isPlainObject } from "./value-schemas.js";

/** Pattern every Custom Block's `type` / `customType` identifier must match. */
export const CUSTOM_BLOCK_TYPE_PATTERN = /^[a-z][a-z0-9:_-]{0,63}$/u;

/** Built-in Block type names that a Custom Block cannot collide with. */
const RESERVED_BLOCK_TYPES = new Set([
  "button",
  "custom",
  "divider",
  "heading",
  "html",
  "image",
  "menu",
  "social",
  "spacer",
  "table",
  "text",
  "video",
]);

interface PublicSettingsFieldBase {
  readonly key: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly default?: unknown;
  readonly required?: boolean | undefined;
}

export interface PublicSettingsSelectOption {
  readonly label: string;
  readonly value: string | number;
  readonly description?: string | undefined;
}

export interface PublicSettingsListItemField {
  readonly key: string;
  readonly label: string;
  readonly type: "text" | "url" | "number" | "color";
  readonly placeholder?: string | undefined;
}

/**
 * Plain-label declarative settings field for Host app Custom Blocks.
 * Requires no internal `labelId` keys.
 */
export type PublicSettingsField = PublicSettingsFieldBase &
  (
    | { readonly type: "text"; readonly placeholder?: string | undefined }
    | {
        readonly type: "textarea";
        readonly placeholder?: string | undefined;
        readonly rows?: number | undefined;
      }
    | {
        readonly type: "number";
        readonly min?: number | undefined;
        readonly max?: number | undefined;
        readonly unit?: string | undefined;
      }
    | { readonly type: "color"; readonly solidOnly?: boolean | undefined }
    | {
        readonly type: "select";
        readonly options: readonly PublicSettingsSelectOption[];
      }
    | { readonly type: "toggle" }
    | { readonly type: "url"; readonly placeholder?: string | undefined }
    | { readonly type: "image" }
    | { readonly type: "datetime" }
    | {
        readonly type: "list";
        readonly itemLabel: string;
        readonly addLabel?: string | undefined;
        readonly itemFields: readonly PublicSettingsListItemField[];
      }
  );

/** Context passed to a Custom Block's `renderHtml`, `renderText`, and `renderCanvas`. */
export interface CustomBlockRenderContext {
  readonly style: EmailStyle;
  readonly settings: EmailSettings;
  readonly device?: "desktop" | "phone" | undefined;
  readonly sampleValues?: Readonly<Record<string, string>> | undefined;
}

/** A problem reported by a Custom Block's `check()` hook. */
export interface CustomBlockCheckProblem {
  readonly code?: string | undefined;
  readonly message: string;
  readonly field?: string | undefined;
}

/** Result returned by a Custom Block's optional `validate()` hook. */
export type CustomBlockValidationResult<Props extends object = object> =
  | { readonly ok: true; readonly value: Props }
  | { readonly ok: false; readonly reason: string };

type BivariantFn<Args extends readonly unknown[], Return> = {
  // oxlint-disable-next-line typescript/method-signature-style -- Bivariant callback so CustomBlockDefinition<Props> is assignable to CustomBlockDefinition without `any`.
  call(...args: Args): Return;
}["call"];

/**
 * 1-file declarative definition of a Host app Custom Block.
 * Output from `renderHtml` and `renderCanvas` is always sanitized through
 * `sanitizeEmailHtml()`.
 */
export interface CustomBlockDefinition<Props extends object = object> {
  readonly type: string;
  readonly label: string;
  readonly description?: string | undefined;
  /** Optional safe icon key or SVG path string. */
  readonly icon?: string | undefined;
  readonly category?: string | undefined;
  readonly defaults: Props;
  readonly fields: readonly PublicSettingsField[];
  readonly validate?: (
    props: Record<string, unknown>
  ) => CustomBlockValidationResult<Props>;
  readonly renderHtml: BivariantFn<
    [props: Props, ctx: CustomBlockRenderContext],
    string
  >;
  readonly renderText?: BivariantFn<
    [props: Props, ctx: CustomBlockRenderContext],
    string
  >;
  readonly renderCanvas?: BivariantFn<
    [props: Props, ctx: CustomBlockRenderContext],
    string
  >;
  readonly check?: BivariantFn<
    [
      props: Props,
      ctx: { readonly style: EmailStyle; readonly settings: EmailSettings },
    ],
    readonly CustomBlockCheckProblem[]
  >;
}

/**
 * Validates and freezes a 1-file declarative Custom Block definition with full
 * TypeScript inference for its `Props`.
 *
 * @param def - Declarative Custom Block definition (type, label, defaults, fields, and `renderHtml`).
 * @returns A frozen `CustomBlockDefinition<Props>` ready to pass to `customBlocks`.
 * @throws {TypeError} If `def` is not a plain object, `fields` is not an array, or `renderHtml` is not a function.
 * @throws {Error} If `type`, `label`, or `defaults` are invalid or `type` collides with a built-in Block type.
 */
export const defineCustomBlock = <Props extends object = object>(
  def: CustomBlockDefinition<Props>
): CustomBlockDefinition<Props> => {
  if (!isPlainObject(def)) {
    throw new TypeError("Custom block definition must be a plain object");
  }
  if (
    typeof def.type !== "string" ||
    !CUSTOM_BLOCK_TYPE_PATTERN.test(def.type)
  ) {
    throw new Error(
      `Invalid custom block type "${String(def.type)}": must start with a lowercase letter and contain only lowercase letters, digits, ":", "_", or "-" (1–64 chars)`
    );
  }
  if (RESERVED_BLOCK_TYPES.has(def.type)) {
    throw new Error(
      `Custom block type "${def.type}" collides with a built-in Mail Quilt Block type`
    );
  }
  if (typeof def.label !== "string" || def.label.trim() === "") {
    throw new Error(
      `Custom block "${def.type}" must have a non-empty string label`
    );
  }
  if (!isPlainObject(def.defaults)) {
    throw new Error(
      `Custom block "${def.type}" must define plain object defaults`
    );
  }
  if (!Array.isArray(def.fields)) {
    throw new TypeError(
      `Custom block "${def.type}" must define a fields array`
    );
  }
  if (typeof def.renderHtml !== "function") {
    throw new TypeError(
      `Custom block "${def.type}" must provide a renderHtml function`
    );
  }

  return Object.freeze({
    ...def,
    defaults: Object.freeze(structuredClone(def.defaults)),
    fields: Object.freeze([...def.fields]),
  });
};

/**
 * Builds a lookup map of Custom Block definitions, layering caller-supplied
 * definitions over built-in defaults (so callers can override a built-in type
 * such as `"countdown"`).
 */
export const resolveCustomBlockMap = (
  customBlocks: readonly CustomBlockDefinition[] | undefined,
  builtins: readonly CustomBlockDefinition[]
): ReadonlyMap<string, CustomBlockDefinition> => {
  const map = new Map<string, CustomBlockDefinition>();
  for (const def of builtins) {
    map.set(def.type, def);
  }
  if (customBlocks) {
    for (const def of customBlocks) {
      map.set(def.type, def);
    }
  }
  return map;
};
