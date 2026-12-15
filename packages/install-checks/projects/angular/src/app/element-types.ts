// No page shows this. Angular's build type-checks its template, so the types
// Angular gives both elements are read here as an app's templates read them.
import { Component, CUSTOM_ELEMENTS_SCHEMA } from "@angular/core";
import type {
  BlocksDocument,
  MailquiltEditor,
  MailquiltChangeEvent,
  MailquiltErrorEvent,
  MailquiltPresenceEvent,
  MailquiltShell,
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

const editorOnly = <Value>(editor: Value & Typed<Value, MailquiltEditor>) =>
  editor;
const shellOnly = <Value>(shell: Value & Typed<Value, MailquiltShell>) => shell;
const setEditorValue = <Value>(
  editor: Value & Typed<Value, MailquiltEditor>,
  value: BlocksDocument | null
) => {
  editor.value = value;
};
const setShellValue = <Value>(
  shell: Value & Typed<Value, MailquiltShell>,
  value: BlocksDocument | null
) => {
  shell.value = value;
};
const changeOnly = <Value>(event: Value & Typed<Value, MailquiltChangeEvent>) =>
  event;
const errorOnly = <Value>(event: Value & Typed<Value, MailquiltErrorEvent>) =>
  event;
const presenceOnly = <Value>(
  event: Value & Typed<Value, MailquiltPresenceEvent>
) => event;

@Component({
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  selector: "app-element-types",
  template: `
    <mailquilt-editor
      #editor
      (click)="element(editor); clearEditor(editor, null)"
      (mq-change)="changed($event)"
      (mq-error)="refused($event)"
      (mq-presence)="presence($event)"
    ></mailquilt-editor>
    <mailquilt-shell
      #shell
      (click)="shellElement(shell); clearShell(shell, null)"
      (mq-change)="changed($event)"
      (mq-error)="refused($event)"
      (mq-presence)="presence($event)"
    ></mailquilt-shell>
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
