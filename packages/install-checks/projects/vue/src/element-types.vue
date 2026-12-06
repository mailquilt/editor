<!--
  No page shows this. vue-tsc type-checks it, so a Vue app's types for both
  elements are read here as its own templates read them. A type that fell back
  to `any` would leave an expected error out, which fails the build.
-->
<script setup lang="ts">
import type {
  BlocksDocument,
  MailQuilt,
  MailQuiltShell,
  SelectionTarget,
} from "@mailquilt/editor";

const keep = (email: BlocksDocument) => email;
const show = (reason: string) => reason;
const count = (value: number) => value;
const uploadImage = (file: File) => Promise.resolve({ url: file.name });
const empty: BlocksDocument | null = null;
const maybeEmail: BlocksDocument | undefined = undefined;
const useProgrammatic = (editor: MailQuilt, shell: MailQuiltShell) => {
  const target: SelectionTarget | null = editor.getSelection();
  editor.select(target);
  shell.select({ blockId: "block-1" });
  const stopEditor = editor.subscribeOperations((ops) => ops.length);
  const stopShell = shell.subscribeOperations((ops) => ops.length);
  const applied = editor.apply({ blockId: "block-1", type: "removeBlock" });
  const shellApplied = shell.apply({ rowId: "row-1", type: "removeRow" });
  return { applied, shellApplied, stopEditor, stopShell };
};
void useProgrammatic;
</script>

<template>
  <mail-quilt
    :merge-tags="[{ label: 'First name', name: 'first_name' }]"
    :upload-image="uploadImage"
    :value.prop="null"
    theme="dark"
    @mq-change="keep($event.detail.document)"
    @mq-error="show($event.detail.reason)"
  />
  <mail-quilt
    :merge-tags="[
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
  <mail-quilt :value.prop="maybeEmail" />
  <mail-quilt-shell
    :value.prop="null"
    actions="export-html"
    heading="Newsletter"
    save-key="my-app:email"
    theme="auto"
    @mq-change="keep($event.detail.document)"
    @mq-error="show($event.detail.reason)"
  />
  <mail-quilt-shell :value.prop="empty" />
  <mail-quilt-shell :value.prop="maybeEmail" />

  <!-- @vue-expect-error The theme is light, dark or auto. -->
  <mail-quilt theme="blue" />
  <!-- @vue-expect-error An email isn't a number. -->
  <mail-quilt :value.prop="42" />
  <!-- @vue-expect-error An email isn't a number. -->
  <mail-quilt-shell :value.prop="42" />
  <!-- @vue-expect-error The email is an object, not a number. -->
  <mail-quilt @mq-change="count($event.detail.document)" />
  <!-- @vue-expect-error A reason is text. -->
  <mail-quilt-shell @mq-error="count($event.detail.reason)" />
  <!-- @vue-expect-error A tag needs the name that goes between its braces. -->
  <mail-quilt-shell :merge-tags="[{ label: 'First name' }]" />
</template>
