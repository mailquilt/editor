// No page shows this. Angular's build type-checks its template, so the types
// Angular gives both elements are read here as an app's templates read them.
import { Component, CUSTOM_ELEMENTS_SCHEMA } from "@angular/core";
import type {
  BlocksDocument,
  MailQuilt,
  MailQuiltChangeEvent,
  MailQuiltErrorEvent,
  MailQuiltPresenceEvent,
  MailQuiltShell,
} from "@mailquilt/editor";

/**
 * Takes only a value of type `Expected`. Angular has no expected-error comment
 * for templates, and a type that fell back to `any` would pass any check, so
 * this refuses `any` itself, and the build fails.
 */
type Typed<Value, Expected> = 0 extends 1 & Value
  ? never
  : Value extends Expected
    ? Value
    : never;

const editorOnly = <Value>(editor: Value & Typed<Value, MailQuilt>) => editor;
const shellOnly = <Value>(shell: Value & Typed<Value, MailQuiltShell>) => shell;
const setEditorValue = <Value>(
  editor: Value & Typed<Value, MailQuilt>,
  value: BlocksDocument | null
) => {
  editor.value = value;
};
const setShellValue = <Value>(
  shell: Value & Typed<Value, MailQuiltShell>,
  value: BlocksDocument | null
) => {
  shell.value = value;
};
const changeOnly = <Value>(event: Value & Typed<Value, MailQuiltChangeEvent>) =>
  event;
const errorOnly = <Value>(event: Value & Typed<Value, MailQuiltErrorEvent>) =>
  event;
const presenceOnly = <Value>(
  event: Value & Typed<Value, MailQuiltPresenceEvent>
) => event;

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: "app-element-types",
  template: `
    <mail-quilt
      #editor
      (click)="element(editor); clearEditor(editor, null)"
      (mq-change)="changed($event)"
      (mq-error)="refused($event)"
      (mq-presence)="presence($event)"
    ></mail-quilt>
    <mail-quilt-shell
      #shell
      (click)="shellElement(shell); clearShell(shell, null)"
      (mq-change)="changed($event)"
      (mq-error)="refused($event)"
      (mq-presence)="presence($event)"
    ></mail-quilt-shell>
  `,
})
export class ElementTypes {
  protected readonly element = editorOnly;
  protected readonly shellElement = shellOnly;
  protected readonly clearEditor = setEditorValue;
  protected readonly clearShell = setShellValue;
  protected readonly changed = changeOnly;
  protected readonly refused = errorOnly;
  protected readonly presence = presenceOnly;
}
