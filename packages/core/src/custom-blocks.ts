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

interface PublicSettingsFieldBase<Props extends object = object> {
  readonly key: string;
  readonly label: string;
  readonly description?: string | undefined;
  /** Optional collapsible/visual section heading grouping related fields in the Inspector. */
  readonly group?: string | undefined;
  readonly default?: unknown;
  readonly required?: boolean | undefined;
  /**
   * Optional predicate controlling whether this field is shown in the editor
   * Inspector for the Block's current `data` props. Ignored on the server and
   * in AI/MCP schema catalogs.
   */
  readonly when?: BivariantFn<[props: Props], boolean> | undefined;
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
export type PublicSettingsField<Props extends object = object> =
  PublicSettingsFieldBase<Props> &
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

/** Context passed to a Custom Block's interactive `action.run()` callback in the editor. */
export interface CustomBlockActionContext {
  readonly blockId: string;
  readonly style: EmailStyle;
  readonly settings: EmailSettings;
}

/**
 * Interactive Inspector action for a Custom Block (for example, opening the
 * Host app's own product picker modal and returning updated props to commit
 * atomically as one undo step). Ignored by server renderers, AI, and MCP.
 */
export interface CustomBlockAction<Props extends object = object> {
  readonly id: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly when?: BivariantFn<[props: Props], boolean> | undefined;
  readonly run: BivariantFn<
    [props: Props, ctx: CustomBlockActionContext],
    | Partial<Props>
    | null
    | undefined
    | Promise<Partial<Props> | null | undefined>
  >;
}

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
  readonly fields: readonly PublicSettingsField<Props>[];
  /** Optional interactive Inspector actions (e.g. host catalog/entity pickers). */
  readonly actions?: readonly CustomBlockAction<Props>[] | undefined;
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

const validateCustomBlockActions = <Props extends object>(
  type: string,
  actions: readonly CustomBlockAction<Props>[]
): readonly CustomBlockAction<Props>[] => {
  if (!Array.isArray(actions)) {
    throw new TypeError(`Custom block "${type}" actions must be an array`);
  }
  const seenActionIds = new Set<string>();
  for (const action of actions) {
    if (
      !isPlainObject(action) ||
      typeof action.id !== "string" ||
      action.id.trim() === "" ||
      typeof action.label !== "string" ||
      action.label.trim() === "" ||
      typeof action.run !== "function"
    ) {
      throw new TypeError(
        `Custom block "${type}" action must define non-empty id, label, and run function`
      );
    }
    if (seenActionIds.has(action.id)) {
      throw new Error(
        `Custom block "${type}" defines duplicate action id "${action.id}"`
      );
    }
    seenActionIds.add(action.id);
  }
  return Object.freeze([...actions]);
};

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
      `Custom block type "${def.type}" collides with a built-in Mailquilt Block type`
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
  const frozenActions =
    def.actions === undefined
      ? undefined
      : validateCustomBlockActions(def.type, def.actions);

  return Object.freeze({
    ...def,
    ...(frozenActions === undefined ? {} : { actions: frozenActions }),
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
