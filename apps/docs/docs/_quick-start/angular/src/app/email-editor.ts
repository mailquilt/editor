import { Component, CUSTOM_ELEMENTS_SCHEMA, signal } from "@angular/core";
import "@mailquilt/editor";
import type { EmailDocument, MailquiltEditor } from "@mailquilt/editor";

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

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: "app-email-editor",
  template: `
    <main>
      <mailquilt-editor
        #editor
        [value]="email()"
        (mq-change)="save($event.detail.document)"
        (mq-error)="loadError.set($event.detail.reason)"
      ></mailquilt-editor>
      <button (click)="exportHtml(editor)" type="button">Export HTML</button>
      <output id="exported-html">{{ html() }}</output>
      <output id="load-error">{{ loadError() }}</output>
    </main>
  `,
})
export class EmailEditor {
  protected readonly email = signal(savedEmail());
  protected readonly html = signal("");
  protected readonly loadError = signal("");

  protected save(email: EmailDocument) {
    this.email.set(email);
    try {
      localStorage.setItem("email", JSON.stringify(email));
    } catch {
      // Storage is blocked or full.
    }
  }

  protected async exportHtml(editor: MailquiltEditor) {
    try {
      this.html.set(await editor.exportHtml());
    } catch (error) {
      this.loadError.set(
        error instanceof Error ? error.message : String(error)
      );
    }
  }
}
