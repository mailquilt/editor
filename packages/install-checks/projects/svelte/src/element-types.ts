// No page imports this. svelte-check type-checks it, so a Svelte app's types
// for both elements are read here, as the attributes its markup takes. A type
// that fell back to `any` would leave an expected error out, which fails the
// build.
import type {
  EmailDocument,
  LocalPresenceState,
  MailquiltEditor,
  MailquiltShell,
  SelectionTarget,
} from "@mailquilt/editor";
import type { SvelteHTMLElements } from "svelte/elements";

const keep = (email: EmailDocument) => email;
const show = (reason: string) => reason;
const trackPresence = (state: LocalPresenceState) => state;

export const editor: SvelteHTMLElements["mailquilt-editor"] = {
  comments: [],
  locale: "fr",
  mergeTags: [{ label: "First name", name: "first_name" }],
  "onmq-change": (event) => keep(event.detail.document),
  "onmq-error": (event) => show(event.detail.reason),
  "onmq-presence": (event) => trackPresence(event.detail),
  presence: [{ color: "#2563eb", name: "Maya Lin", userId: "u1" }],
  theme: "dark",
  uploadImage: (file) => Promise.resolve({ url: file.name }),
};

export const shell: SvelteHTMLElements["mailquilt-shell"] = {
  actions: "export-html",
  comments: [],
  heading: "Newsletter",
  locale: "fr",
  "onmq-change": (event) => keep(event.detail.document),
  "onmq-error": (event) => show(event.detail.reason),
  "onmq-presence": (event) => trackPresence(event.detail),
  presence: [{ color: "#2563eb", name: "Maya Lin", userId: "u1" }],
  saveKey: "my-app:email",
  theme: "auto",
};

export const shellWithSaveKeyAttribute: SvelteHTMLElements["mailquilt-shell"] =
  {
    "save-key": "my-app:email",
  };

export const emptyEditor: SvelteHTMLElements["mailquilt-editor"] = {
  mergeTags: [
    {
      label: undefined,
      name: "first_name",
      sample: undefined,
      unsubscribe: undefined,
    },
  ],
  strings: { "topBar.undo": undefined },
  value: null,
};

export const undefinedEditor: SvelteHTMLElements["mailquilt-editor"] = {
  locale: undefined,
  value: undefined,
};

export const emptyShell: SvelteHTMLElements["mailquilt-shell"] = {
  value: null,
};

export const undefinedShell: SvelteHTMLElements["mailquilt-shell"] = {
  locale: undefined,
  value: undefined,
};

export const unknownTheme: SvelteHTMLElements["mailquilt-editor"] = {
  // @ts-expect-error The theme is light, dark or auto.
  theme: "blue",
};

export const invalidLocale: SvelteHTMLElements["mailquilt-editor"] = {
  // @ts-expect-error locale must be a string or undefined.
  locale: 42,
};

export const invalidShellLocale: SvelteHTMLElements["mailquilt-shell"] = {
  // @ts-expect-error locale must be a string or undefined.
  locale: 42,
};

// @ts-expect-error An email isn't a number.
export const notAnEmail: SvelteHTMLElements["mailquilt-editor"] = { value: 42 };

export const notAShellEmail: SvelteHTMLElements["mailquilt-shell"] = {
  // @ts-expect-error An email isn't a number.
  value: 42,
};

export const notANumber: SvelteHTMLElements["mailquilt-shell"] = {
  "onmq-change": (event) => {
    // @ts-expect-error The email is an object, not a number.
    const count: number = event.detail.document;
    return count;
  },
};

export const unnamedTag: SvelteHTMLElements["mailquilt-shell"] = {
  // @ts-expect-error A tag needs the name that goes between its braces.
  mergeTags: [{ label: "First name" }],
};

export const programmatic = (
  editorEl: MailquiltEditor,
  shellEl: MailquiltShell
) => {
  const selection: SelectionTarget | null = editorEl.getSelection();
  editorEl.select(selection);
  shellEl.select({ rowId: "row-1" });
  const stop = shellEl.subscribeOperations((ops, meta) =>
    meta.origin === "remote" ? 0 : ops.length
  );
  editorEl.setPresence("u1", { color: "#2563eb", name: "Maya Lin" });
  editorEl.clearPresence();
  shellEl.setPresence("u1", null);
  shellEl.clearPresence();
  return {
    applied: editorEl.apply({ blockId: "block-1", type: "removeBlock" }),
    remoteApplied: editorEl.applyRemote([]),
    shellRemoteApplied: shellEl.applyRemote([]),
    shellSelection: shellEl.getSelection(),
    stop,
  };
};
