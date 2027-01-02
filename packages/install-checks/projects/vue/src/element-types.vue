<!--
  No page shows this. vue-tsc type-checks it, so a Vue app's types for both
  elements are read here as its own templates read them. A type that fell back
  to `any` would leave an expected error out, which fails the build.
-->
<script setup lang="ts">
import type {
  CollaboratorPresence,
  CommentThread,
  EmailDocument,
  LocalPresenceState,
  MailquiltEditor,
  MailquiltShell,
  SelectionTarget,
} from "@mailquilt/editor";

const keep = (email: EmailDocument) => email;
const show = (reason: string) => reason;
const trackPresence = (state: LocalPresenceState) => state;
const count = (value: number) => value;
const uploadImage = (file: File) => Promise.resolve({ url: file.name });
const peers: readonly CollaboratorPresence[] = [
  { color: "#2563eb", name: "Maya Lin", userId: "u1" },
];
const threads: readonly CommentThread[] = [];
const empty: EmailDocument | null = null;
const maybeEmail: EmailDocument | undefined = undefined;
const useProgrammatic = (editor: MailquiltEditor, shell: MailquiltShell) => {
  const target: SelectionTarget | null = editor.getSelection();
  editor.select(target);
  shell.select({ blockId: "block-1" });
  const stopEditor = editor.subscribeOperations((ops, meta) =>
    meta.origin === "remote" ? 0 : ops.length
  );
  const stopShell = shell.subscribeOperations((ops, meta) =>
    meta.origin === "remote" ? 0 : ops.length
  );
  const applied = editor.apply({ blockId: "block-1", type: "removeBlock" });
  const shellApplied = shell.apply({ rowId: "row-1", type: "removeRow" });
  const remoteApplied = editor.applyRemote([]);
  const shellRemoteApplied = shell.applyRemote([]);
  editor.setPresence("u1", { color: "#2563eb", name: "Maya" });
  editor.clearPresence();
  shell.setPresence("u1", null);
  shell.clearPresence();
  return {
    applied,
    remoteApplied,
    shellApplied,
    shellRemoteApplied,
    stopEditor,
    stopShell,
  };
};
void useProgrammatic;
</script>

<template>
  <mailquilt-editor
    :comments="threads"
    :mergeTags="[{ label: 'First name', name: 'first_name' }]"
    :presence="peers"
    :saveRow="() => undefined"
    :uploadImage="uploadImage"
    :value.prop="null"
    locale="fr"
    theme="dark"
    @mq-change="keep($event.detail.document)"
    @mq-error="show($event.detail.reason)"
    @mq-presence="trackPresence($event.detail)"
  />
  <mailquilt-editor
    :mergeTags="[
      {
        label: undefined,
        name: 'first_name',
        sample: undefined,
        unsubscribe: undefined,
      },
    ]"
    :strings="{ 'topBar.undo': undefined }"
    :value.prop="empty"
  />
  <mailquilt-editor :value.prop="maybeEmail" />
  <mailquilt-shell
    :comments="threads"
    :presence="peers"
    :value.prop="null"
    actions="export-html"
    heading="Newsletter"
    locale="fr"
    save-key="my-app:email"
    theme="auto"
    @mq-change="keep($event.detail.document)"
    @mq-error="show($event.detail.reason)"
    @mq-presence="trackPresence($event.detail)"
  />
  <mailquilt-shell :value.prop="empty" />
  <mailquilt-shell :value.prop="maybeEmail" />

  <!-- @vue-expect-error The theme is light, dark or auto. -->
  <mailquilt-editor theme="blue" />
  <!-- @vue-expect-error An email isn't a number. -->
  <mailquilt-editor :value.prop="42" />
  <!-- @vue-expect-error An email isn't a number. -->
  <mailquilt-shell :value.prop="42" />
  <!-- @vue-expect-error The email is an object, not a number. -->
  <mailquilt-editor @mq-change="count($event.detail.document)" />
  <!-- @vue-expect-error A reason is text. -->
  <mailquilt-shell @mq-error="count($event.detail.reason)" />
  <!-- @vue-expect-error A tag needs the name that goes between its braces. -->
  <mailquilt-shell :mergeTags="[{ label: 'First name' }]" />
  <!-- @vue-expect-error locale must be a string or undefined. -->
  <mailquilt-editor :locale="42" />
  <!-- @vue-expect-error locale must be a string or undefined. -->
  <mailquilt-shell :locale="42" />
</template>
