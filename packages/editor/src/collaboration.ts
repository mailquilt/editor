import type {
  CollaboratorPresence,
  CommentTarget,
  PresenceTarget,
} from "@mailquilt/core";
import type { Schema } from "prosemirror-model";
import type { Plugin } from "prosemirror-state";

import type { Mode } from "./top-bar.js";

/** Local user's live focus/selection state emitted on `mq-presence`. */
export interface LocalPresenceState {
  readonly editing: boolean;
  readonly mode: Mode;
  readonly target: PresenceTarget;
}

/** Fired when the local user's selection target, editing state, or mode changes. */
export type MailQuiltPresenceEvent = CustomEvent<LocalPresenceState>;

/** Payload passed to `onCreateComment` when the user submits a new review thread. */
export interface CreateCommentInput {
  readonly body: string;
  readonly target: CommentTarget;
}

/** Payload passed to `onReplyComment` when the user replies to an existing thread. */
export interface ReplyCommentInput {
  readonly body: string;
  readonly threadId: string;
}

/** Payload passed to `onResolveComment` when the user resolves or reopens a thread. */
export interface ResolveCommentInput {
  readonly resolved: boolean;
  readonly threadId: string;
}

/** Payload passed to `onDeleteComment` when deleting a message or an entire thread. */
export interface DeleteCommentInput {
  readonly messageId?: string | undefined;
  readonly threadId: string;
}

/** Context passed to `richTextPlugins` whenever a Heading or Text Block mounts a ProseMirror view. */
export interface RichTextPluginContext {
  readonly blockId: string;
  readonly blockType: "heading" | "text";
  readonly schema: Schema;
}

/**
 * Return value for `richTextPlugins` when a host needs cleanup (`destroy`) or
 * wants a CRDT plugin (such as `y-prosemirror`) to own remote text sync.
 */
export interface RichTextCollaborationBinding {
  readonly destroy?: (() => void) | undefined;
  /**
   * When `true`, Mail Quilt leaves remote rich-text reconciliation for this
   * Block to the plugin instead of reconciling via `setContent()` on remote
   * `Operation` batches.
   */
  readonly managesRemoteSync?: boolean | undefined;
  readonly plugins: readonly Plugin[];
}

/**
 * Optional ProseMirror plugin factory mounted per rich-text Block (`heading` /
 * `text`) so hosts can plug in `y-prosemirror` or custom ProseMirror plugins
 * without bundling any CRDT library inside Mail Quilt.
 */
export type RichTextPluginProvider = (
  context: RichTextPluginContext
) => readonly Plugin[] | RichTextCollaborationBinding | null | undefined;

const HEX_SHORT_RE = /^#(?<hex>[\da-f]{3})$/iu;
const HEX_LONG_RE = /^#(?<hex>[\da-f]{6})$/iu;
const RGB_RE =
  /^rgba?\(\s*(?<r>\d{1,3})\s*,\s*(?<g>\d{1,3})\s*,\s*(?<b>\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)$/iu;
const SAFE_COLOR_RE =
  /^(?:#[\da-f]{3,8}|(?:rgb|hsl)a?\([\d.,%\s/]+\)|[a-z]{3,24})$/iu;

const parseRgb = (color: string): [number, number, number] | undefined => {
  const trimmed = color.trim();
  const shortHex = HEX_SHORT_RE.exec(trimmed)?.groups?.hex;
  if (shortHex) {
    const [r, g, b] = shortHex;
    return [
      Number.parseInt(`${r}${r}`, 16),
      Number.parseInt(`${g}${g}`, 16),
      Number.parseInt(`${b}${b}`, 16),
    ];
  }
  const longHex = HEX_LONG_RE.exec(trimmed)?.groups?.hex;
  if (longHex) {
    return [
      Number.parseInt(longHex.slice(0, 2), 16),
      Number.parseInt(longHex.slice(2, 4), 16),
      Number.parseInt(longHex.slice(4, 6), 16),
    ];
  }
  const rgb = RGB_RE.exec(trimmed)?.groups;
  if (rgb?.r && rgb.g && rgb.b) {
    return [
      Math.min(255, Math.trunc(Number(rgb.r))),
      Math.min(255, Math.trunc(Number(rgb.g))),
      Math.min(255, Math.trunc(Number(rgb.b))),
    ];
  }
  return undefined;
};

const channelLuminance = (value: number): number => {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

const relativeLuminance = ([r, g, b]: [number, number, number]): number =>
  0.2126 * channelLuminance(r) +
  0.7152 * channelLuminance(g) +
  0.0722 * channelLuminance(b);

const contrastRatio = (l1: number, l2: number): number => {
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
};

// Relative luminance of #14161a (dark ink) and #ffffff (light ink).
const DARK_INK_LUMINANCE = relativeLuminance([20, 22, 26]);
const LIGHT_INK_LUMINANCE = 1;

/**
 * Picks `#14161a` or `#ffffff` for maximum WCAG contrast on a collaborator's
 * badge or avatar color.
 */
export const contrastTextOnColor = (color: string): "#14161a" | "#ffffff" => {
  const rgb = parseRgb(color);
  if (!rgb) {
    return "#ffffff";
  }
  const bg = relativeLuminance(rgb);
  return contrastRatio(bg, DARK_INK_LUMINANCE) >
    contrastRatio(bg, LIGHT_INK_LUMINANCE)
    ? "#14161a"
    : "#ffffff";
};

/** Validates a collaborator color string so arbitrary CSS cannot leak into `style`. */
export const safeCollaboratorColor = (color: string | undefined): string => {
  const trimmed = color?.trim();
  if (trimmed && SAFE_COLOR_RE.test(trimmed)) {
    return trimmed;
  }
  return "#2563eb";
};

/** Allows only safe HTTP(S) or `data:image/*` avatar URLs. */
export const safeAvatarUrl = (url: string | undefined): string | undefined => {
  const trimmed = url?.trim();
  if (!trimmed) {
    return undefined;
  }
  if (trimmed.startsWith("data:image/")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
  } catch {
    return undefined;
  }
  return undefined;
};

/** Returns 1–2 uppercase initials for a collaborator or comment author. */
export const initialsOf = (name: string): string => {
  const parts = name
    .trim()
    .split(/\s+/u)
    .filter((part) => part.length > 0);
  if (parts.length === 0) {
    return "?";
  }
  if (parts.length === 1) {
    const [only = ""] = parts;
    return [...only].slice(0, 2).join("").toUpperCase();
  }
  const [firstPart = ""] = parts;
  const [first = ""] = [...firstPart];
  const [last = ""] = [...(parts.at(-1) ?? "")];
  return `${first}${last}`.toUpperCase();
};

/**
 * Merges declarative `presence` entries with imperative `setPresence()`
 * overrides, excluding the local `currentUserId` when set.
 */
export const resolveCollaborators = (
  propList: readonly CollaboratorPresence[] | undefined,
  overrides: ReadonlyMap<string, CollaboratorPresence | null>,
  currentUserId: string | undefined
): CollaboratorPresence[] => {
  const byId = new Map<string, CollaboratorPresence>();
  if (Array.isArray(propList)) {
    for (const item of propList) {
      if (item && typeof item.userId === "string" && item.userId.length > 0) {
        byId.set(item.userId, item);
      }
    }
  }
  for (const [userId, override] of overrides) {
    if (override === null) {
      byId.delete(userId);
    } else {
      byId.set(userId, override);
    }
  }
  if (currentUserId) {
    byId.delete(currentUserId);
  }
  return [...byId.values()];
};

/** Formats an ISO comment timestamp using `Intl.RelativeTimeFormat` / `DateTimeFormat`. */
export const formatCommentTime = (
  iso: string,
  lang: string,
  justNowLabel: string
): string => {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    return iso;
  }
  const diffSec = Math.round((ms - Date.now()) / 1000);
  const absSec = Math.abs(diffSec);
  if (absSec < 45) {
    return justNowLabel;
  }
  try {
    const rtf = new Intl.RelativeTimeFormat(lang || "en", {
      numeric: "auto",
      style: "narrow",
    });
    if (absSec < 3600) {
      return rtf.format(Math.round(diffSec / 60), "minute");
    }
    if (absSec < 86_400) {
      return rtf.format(Math.round(diffSec / 3600), "hour");
    }
    if (absSec < 86_400 * 14) {
      return rtf.format(Math.round(diffSec / 86_400), "day");
    }
    return new Intl.DateTimeFormat(lang || "en", {
      day: "numeric",
      month: "short",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString();
  }
};

/** Normalizes a `richTextPlugins` return value into a consistent binding object. */
export const resolveRichTextPlugins = (
  provider: RichTextPluginProvider | undefined,
  context: RichTextPluginContext
): RichTextCollaborationBinding | undefined => {
  if (!provider) {
    return undefined;
  }
  const result = provider(context);
  if (!result) {
    return undefined;
  }
  if (Array.isArray(result)) {
    return result.length > 0 ? { plugins: result } : undefined;
  }
  if (
    typeof result === "object" &&
    "plugins" in result &&
    Array.isArray(result.plugins)
  ) {
    return result;
  }
  return undefined;
};

/** Deep equality check for `LocalPresenceState` to avoid noisy duplicate `mq-presence` events. */
export const isSameLocalPresence = (
  a: LocalPresenceState | undefined,
  b: LocalPresenceState
): boolean => {
  if (!a || a.editing !== b.editing || a.mode !== b.mode) {
    return false;
  }
  if (a.target.type !== b.target.type) {
    return false;
  }
  if (a.target.type === "block" && b.target.type === "block") {
    return a.target.blockId === b.target.blockId;
  }
  if (a.target.type === "column" && b.target.type === "column") {
    return a.target.columnId === b.target.columnId;
  }
  if (a.target.type === "row" && b.target.type === "row") {
    return a.target.rowId === b.target.rowId;
  }
  return true;
};
