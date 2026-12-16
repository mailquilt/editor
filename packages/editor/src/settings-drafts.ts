import type { ApplyResult, Command } from "@mailquilt/core";
import type { SettingsField } from "@mailquilt/core/internal";

import { isAllowedLinkEntry, linkToSave } from "./links.js";
import { placeIn } from "./positions.js";
import type { StringId } from "./strings.js";
import type { Text, TextValues } from "./text.js";

/** One group of controls, and what its fields change. */
export interface SettingsSection {
  /** Unique in the panel. Part of the controls' IDs. */
  id: string;
  legend: string;
  /** Keeps a refused value with what it was typed for. */
  targetId: string;
  fields: readonly SettingsField[];
  values: Record<string, unknown>;
  /** What a color picker shows with no color set: what's behind it. */
  unsetColor?: string;
  /**
   * Set in the Phone view, where a field with a key in `keys` changes its
   * Phone value. `values` then holds each Phone value in place of its
   * setting, and `desktop` the settings themselves.
   */
  phone?: {
    keys: ReadonlySet<string>;
    /** The Phone values that are set. */
    set: Readonly<Record<string, unknown>>;
    desktop: Readonly<Record<string, unknown>>;
  };
  command: (changes: Record<string, unknown>) => Command;
  /** Runs only after `apply(command(changes))` succeeds (`result.ok`). */
  onApplied?: (changes: Record<string, unknown>) => void;
  /**
   * More for some fields, by key: a control beside the field, and what went
   * wrong with it that isn't a refusal of what was typed, such as an upload.
   */
  extras?: Readonly<
    Record<
      string,
      {
        after?: unknown;
        control?: unknown;
        error?: string | undefined;
        placeholder?: string;
        refusal?: { count: number; message: string } | undefined;
      }
    >
  >;
}

/**
 * What's typed in a field. A number field the browser can't read, such as
 * "1e", has empty text and `badInput`.
 */
export interface Typed {
  text: string;
  badInput: boolean;
}

/** Text in a field that isn't the document's value. */
export interface FieldDraft extends Typed {
  /**
   * How many times a person's tries to commit it were refused, or 0. Each one
   * counts, so the same refusal again is a new alert and is read out.
   */
  refusals: number;
}

/** A field whose value is a list of items, each with its own text. */
export type ListField = Extract<SettingsField, { type: "list" }>;

export type ListItem = Readonly<Record<string, unknown>>;

/** One of a list field's items, by its key, and one of its fields, by its key. */
export interface ListPart {
  item: string;
  key: string;
}

/**
 * What a person does to a list field's items, each found by its key. An item
 * added to a list with options is for the option `item`.
 */
export type ListChange =
  | { type: "add"; item?: string }
  | { type: "move"; item: string; step: -1 | 1 }
  | { type: "remove"; item: string };

/** Where focus goes in a list field: the way to add an item, or a part of one. */
export type ListFocus =
  | { control: "add" }
  | { control: "moveDown" | "moveUp" | "remove" | "text"; item: string };

/**
 * What's typed in the settings fields and isn't the email's value, and what the
 * fields report as it's typed and committed.
 */
export interface SettingsDrafts {
  draftOf: (key: string) => FieldDraft | undefined;
  /** Forgets what was typed in fields that are no longer shown, including list-item drafts. */
  drop: (section: SettingsSection, fields: readonly SettingsField[]) => void;
  /**
   * Each change to what's typed, before it's committed. In a list field, it's
   * typed in `part`, one of an item's fields.
   */
  onInput: (
    section: SettingsSection,
    field: SettingsField,
    typed: Typed,
    part?: ListPart
  ) => void;
  onCommit: (
    section: SettingsSection,
    field: SettingsField,
    typed: Typed,
    part?: ListPart,
    mergeKey?: string
  ) => void;
  /**
   * Adds, moves or removes an item of a list field. With `followFocus`, as from
   * the keyboard or a button that has focus, focus goes with the change, and a
   * new item's text takes focus either way.
   */
  changeList: (
    section: SettingsSection,
    field: ListField,
    change: ListChange,
    followFocus: boolean
  ) => void;
}

/** The `id` of a field's control, or of a list field's items. */
export const fieldId = (
  { id }: Pick<SettingsSection, "id">,
  { key }: Pick<SettingsField, "key">
) => `settings-${id}-${key}`;

export const itemsOf = (field: ListField, values: Record<string, unknown>) =>
  (values[field.key] as readonly ListItem[] | undefined) ?? [];

/** An item's key: its option, or in a list without options, its position. */
export const keyOf = (
  field: ListField,
  entry: ListItem | undefined,
  index: number
) =>
  field.itemKey === undefined
    ? String(index)
    : String(entry?.[field.itemKey] ?? "");

const indexOf = (field: ListField, items: readonly ListItem[], item: string) =>
  field.itemKey === undefined
    ? Number(item)
    : items.findIndex((entry, index) => keyOf(field, entry, index) === item);

/**
 * One of a field's texts, which core names by ID. Each ID core gives is one of
 * the editor's, which a test checks.
 */
export const fieldWords = (id: string, textOf: Text, values?: TextValues) =>
  textOf(id as StringId, values);

/** A field's help, each sentence a text of its own, then the Merge Tag hint. */
export const descriptionOf = (
  ids: readonly (string | undefined)[],
  hint: string,
  textOf: Text
) =>
  [...ids.map((id) => id && fieldWords(id, textOf)), hint]
    .filter(Boolean)
    .join(" ");

/**
 * What a person calls the item at `index`: its option, or in a list without
 * options, its first field's text, or else its position, such as "Link 2".
 */
export const itemLabel = (
  field: ListField,
  items: readonly ListItem[],
  index: number,
  textOf: Text
) => {
  const entry = items[index];
  if (field.itemKey !== undefined) {
    const value = entry?.[field.itemKey];
    const option = field.options.find((each) => each.value === value);
    return option ? fieldWords(option.labelId, textOf) : String(value);
  }
  const [first] = field.itemFields;
  const words = first && entry?.[first.key];
  return typeof words === "string"
    ? words
    : fieldWords(field.itemNameId, textOf, { position: String(index + 1) });
};

/**
 * A list field's items after a change, what a screen reader is told of it, and
 * where focus goes: to a new item's text, with the item that moved, or after a
 * removal to the Remove button that took its place, else the way to add one.
 * In a list without options an item's key is its position, so `renamed` says
 * which keys the change gave to which, for what's typed to go with its item.
 */
const validIndex = (index: number, length: number) =>
  Number.isInteger(index) && index >= 0 && index < length;

export const changeList = (
  field: ListField,
  items: readonly ListItem[],
  change: ListChange,
  textOf: Text
):
  | {
      focus: ListFocus;
      items: readonly ListItem[];
      renamed: readonly (readonly [from: string, to: string])[];
      said: string;
    }
  | undefined => {
  const byPosition = field.itemKey === undefined;
  switch (change.type) {
    case "add": {
      const next = [
        ...items,
        byPosition ? {} : { [field.itemKey]: change.item },
      ];
      const index = next.length - 1;
      return {
        focus: { control: "text", item: keyOf(field, next[index], index) },
        items: next,
        renamed: [],
        said: textOf("said.itemAdded", {
          name: itemLabel(field, next, index, textOf),
          ...placeIn(index, next.length),
        }),
      };
    }
    case "move": {
      const index = indexOf(field, items, change.item);
      const to = index + change.step;
      if (!validIndex(index, items.length) || !validIndex(to, items.length)) {
        return undefined;
      }
      const next = items
        .toSpliced(index, 1)
        .toSpliced(to, 0, items[index] ?? {});
      return {
        focus: {
          control: change.step < 0 ? "moveUp" : "moveDown",
          item: keyOf(field, next[to], to),
        },
        items: next,
        renamed: byPosition
          ? [
              [String(index), String(to)],
              [String(to), String(index)],
            ]
          : [],
        said: textOf("said.itemMoved", {
          name: itemLabel(field, next, to, textOf),
          ...placeIn(to, items.length),
        }),
      };
    }
    default: {
      const index = indexOf(field, items, change.item);
      if (!validIndex(index, items.length)) {
        return undefined;
      }
      const next = items.toSpliced(index, 1);
      // The item after it took its place, or else it was the last.
      const neighbour = index < next.length ? index : index - 1;
      return {
        focus:
          neighbour >= 0
            ? {
                control: "remove",
                item: keyOf(field, next[neighbour], neighbour),
              }
            : { control: "add" },
        items: next,
        renamed: byPosition
          ? next
              .slice(index)
              .map((_, offset) => [
                String(index + offset + 1),
                String(index + offset),
              ])
          : [],
        said: textOf("said.itemRemoved", {
          name: itemLabel(field, items, index, textOf),
        }),
      };
    }
  }
};

/** Where what's typed in a field is kept: by its section, target and field. */
export const draftKey = (
  { id, targetId }: Pick<SettingsSection, "id" | "targetId">,
  { key }: Pick<SettingsField, "key">,
  part?: ListPart
) =>
  part === undefined
    ? `${id}:${targetId}:${key}`
    : `${id}:${targetId}:${key}:${part.item}:${part.key}`;

/** A list field's item, by its key. */
const itemOf = (
  field: ListField,
  values: Record<string, unknown>,
  item: string
) => itemsOf(field, values)[indexOf(field, itemsOf(field, values), item)];

/** The field that's typed in: one of a list item's, or else the field itself. */
const typedField = (field: SettingsField, part?: ListPart): SettingsField =>
  (field.type === "list" &&
    field.itemFields.find(({ key }) => key === part?.key)) ||
  field;

/**
 * What a field shows when nothing different has been typed into it, or in a
 * list field, the text of one of an item's fields.
 */
export const fieldText = (
  field: SettingsField,
  values: Record<string, unknown>,
  part?: ListPart
) =>
  field.type === "list"
    ? String(itemOf(field, values, part?.item ?? "")?.[part?.key ?? ""] ?? "")
    : String(values[field.key] ?? field.default ?? "");

/** What a control holds. */
export const typedIn = (
  control: HTMLInputElement | HTMLSelectElement
): Typed => ({
  badInput: control.validity.badInput,
  text: control.value,
});

/**
 * The fields that hold a link, which save the link `linkToSave` gives, and show
 * the link icon in a list's line.
 */
export const LINK_KEYS = new Set(["href", "url"]);

/**
 * What typed text means. Empty asks for the property to be removed. A link
 * field's text gets the scheme it was typed without.
 */
export const fieldValue = (field: SettingsField, typed: Typed) => {
  if (typed.badInput) {
    return Number.NaN;
  }
  const text = typed.text.trim();
  if (field.type === "toggle") {
    return text === "true";
  }
  if (!text) {
    return null;
  }
  if (field.type === "select") {
    // A control's value is text, whatever type the property has. A saved email
    // can have what the list doesn't.
    return (
      field.options.find(({ value }) => String(value) === text)?.value ?? text
    );
  }
  if (field.type === "number") {
    return Number(text);
  }
  return LINK_KEYS.has(field.key) ? linkToSave(text) : text;
};

/**
 * The change that typed text makes: the field's value, or in a list field, the
 * whole list with one item's text set, or taken away when it's empty.
 */
const changeOf = (
  field: SettingsField,
  values: Record<string, unknown>,
  typed: Typed,
  part?: ListPart
) => {
  if (field.type !== "list" || part === undefined) {
    return { [field.key]: fieldValue(field, typed) };
  }
  const text = fieldValue(typedField(field, part), typed);
  const { key } = part;
  return {
    [field.key]: itemsOf(field, values).map((entry, index) => {
      if (keyOf(field, entry, index) !== part.item) {
        return entry;
      }
      const rest = Object.fromEntries(
        Object.entries(entry).filter(([name]) => name !== key)
      );
      return text === null ? rest : { ...rest, [key]: text };
    }),
  };
};

interface DraftsHost {
  /** Applies what a person typed, which can be refused. */
  apply: (command: Command, mergeKey?: string) => ApplyResult | undefined;
  /**
   * Identifies the open email. When it changes during `apply()`, a synchronous
   * `mq-change` listener replaced the email, so post-apply hooks must not run.
   */
  currentEditor?: () => unknown;
  /** Each value a person enters, before it's applied, or types in again. */
  onEnter: (value: unknown) => void;
  requestUpdate: () => void;
  /** Tells a screen reader of a change to a list field. */
  say: (words: string) => void;
  text: Text;
  /** Once the next update has rendered it, in the list field with that `id`. */
  focusInList: (listId: string, at: ListFocus) => void;
}

/** Text in the settings panel that isn't the document's value. */
export const createSettingsDrafts = ({
  apply,
  currentEditor,
  focusInList,
  onEnter,
  requestUpdate,
  say,
  text,
}: DraftsHost) => {
  const drafts = new Map<string, FieldDraft>();

  /** The settings field the key was pressed in, while it holds a draft. */
  const draftKeyOf = ({ target }: KeyboardEvent) => {
    const key = (target as HTMLElement).dataset.draftKey;
    return key !== undefined && drafts.has(key) ? key : undefined;
  };

  const runCommand = (command: Command, mergeKey?: string) =>
    mergeKey === undefined ? apply(command) : apply(command, mergeKey);

  /**
   * Each commit is one undo step. What can't be accepted stays to be fixed. A
   * retry the person didn't ask for doesn't say again what they've been told.
   */
  const commit = (
    section: SettingsSection,
    field: SettingsField,
    typed: Typed,
    retry: boolean,
    part?: ListPart,
    mergeKey?: string
  ) => {
    const key = draftKey(section, field, part);
    const target = typedField(field, part);
    const entered = fieldValue(target, typed);
    onEnter(entered);
    const changes = changeOf(field, section.values, typed, part);
    const before = currentEditor?.();
    const disallowedLink =
      LINK_KEYS.has(target.key) &&
      typeof entered === "string" &&
      !isAllowedLinkEntry(entered);
    const result = disallowedLink
      ? undefined
      : runCommand(section.command(changes), mergeKey);
    if (currentEditor !== undefined && currentEditor() !== before) {
      return;
    }
    if (result?.ok || result?.code === "unchanged") {
      drafts.delete(key);
    } else {
      const refusals = drafts.get(key)?.refusals ?? 0;
      drafts.set(key, {
        ...typed,
        refusals: retry ? refusals : refusals + 1,
      });
    }
    if (result?.ok) {
      section.onApplied?.(changes);
      // A change to one field can make what another was refused for fine.
      // A list item's text isn't retried, as no refusal of one depends on
      // another field.
      for (const other of section.fields) {
        const draft = drafts.get(draftKey(section, other));
        if (draft?.refusals) {
          commit(section, other, draft, true);
        }
      }
    } else {
      requestUpdate();
    }
  };

  const fields: SettingsDrafts = {
    changeList: (section, field, change, followFocus) => {
      const changed = changeList(
        field,
        itemsOf(field, section.values),
        change,
        text
      );
      if (!changed) {
        return;
      }
      const { focus, items, renamed, said } = changed;
      const changes = { [field.key]: items };
      const before = currentEditor?.();
      if (!apply(section.command(changes))?.ok) {
        return;
      }
      if (currentEditor !== undefined && currentEditor() !== before) {
        return;
      }
      section.onApplied?.(changes);
      const keysOf = (item: string) =>
        field.itemFields.map(({ key }) =>
          draftKey(section, field, { item, key })
        );
      if (change.type === "remove") {
        for (const key of keysOf(change.item)) {
          drafts.delete(key);
        }
      }
      // What's typed goes with its item to the key it now has.
      const moved = renamed.flatMap(([from, to]) =>
        keysOf(from).map((key, index) => {
          const draft = drafts.get(key);
          drafts.delete(key);
          return [keysOf(to)[index] ?? "", draft] as const;
        })
      );
      for (const [key, draft] of moved) {
        if (draft) {
          drafts.set(key, draft);
        }
      }
      if (followFocus || change.type === "add") {
        focusInList(fieldId(section, field), focus);
      }
      say(said);
    },
    draftOf: (key) => drafts.get(key),
    drop: (section, dropped) => {
      for (const field of dropped) {
        const prefixKey = draftKey(section, field);
        drafts.delete(prefixKey);
        const itemPrefix = `${prefixKey}:`;
        for (const key of drafts.keys()) {
          if (key.startsWith(itemPrefix)) {
            drafts.delete(key);
          }
        }
      }
    },
    onCommit: (section, field, typed, part, mergeKey) =>
      commit(section, field, typed, false, part, mergeKey),
    onInput: (section, field, typed, part) => {
      const key = draftKey(section, field, part);
      const held = drafts.has(key);
      const refusals = drafts.get(key)?.refusals ?? 0;
      // What isn't a number reads as empty, as if an empty field were unchanged.
      if (
        typed.text === fieldText(field, section.values, part) &&
        !refusals &&
        !typed.badInput
      ) {
        drafts.delete(key);
        // Typed again, which the browser doesn't report as a change.
        onEnter(fieldValue(typedField(field, part), typed));
      } else {
        drafts.set(key, { ...typed, refusals });
      }
      // The field is a place of its own while it holds a draft. A link field
      // shows what it will save as it's typed.
      if (
        drafts.has(key) !== held ||
        LINK_KEYS.has(typedField(field, part).key)
      ) {
        requestUpdate();
      }
    },
  };

  /** Takes back what was typed in the settings field the key was pressed in. */
  const discard = (event: KeyboardEvent) => {
    const key = draftKeyOf(event);
    if (key === undefined) {
      return;
    }
    drafts.delete(key);
    // Its value already reads as empty, so rendering wouldn't clear it.
    const control = event.target as {
      validity?: { badInput?: boolean };
      value?: string;
    } | null;
    if (control?.validity?.badInput) {
      control.value = "";
    }
    requestUpdate();
  };

  return {
    clear: () => drafts.clear(),
    discard,
    fields,
    /** Takes back what was typed in one field, for a value set another way. */
    forget: (key: string) => {
      drafts.delete(key);
    },
  };
};
