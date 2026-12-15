<script setup lang="ts">
import "@mailquilt/editor";
import type { EmailDocument } from "@mailquilt/editor";
import { shallowRef, useTemplateRef } from "vue";

import { starterEmail } from "./starter-email";

/** The email saved in this browser, or the starter email if there's none. */
const savedEmail = (): EmailDocument => {
  try {
    const saved = localStorage.getItem("email");
    return saved ? JSON.parse(saved) : starterEmail;
  } catch {
    // Storage is blocked, or what's saved isn't JSON.
    return starterEmail;
  }
};

const editor = useTemplateRef("editor");
const email = shallowRef(savedEmail());
const html = shallowRef("");
const loadError = shallowRef("");

const save = (next: EmailDocument) => {
  email.value = next;
  try {
    localStorage.setItem("email", JSON.stringify(next));
  } catch {
    // Storage is blocked or full.
  }
};

const exportHtml = async () => {
  try {
    html.value = (await editor.value?.exportHtml()) ?? "";
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : String(error);
  }
};
</script>

<template>
  <main>
    <mailquilt-editor
      ref="editor"
      :value.prop="email"
      @mq-change="save($event.detail.document)"
      @mq-error="loadError = $event.detail.reason"
    />
    <button type="button" @click="exportHtml">Export HTML</button>
    <output id="exported-html">{{ html }}</output>
    <output id="load-error">{{ loadError }}</output>
  </main>
</template>
