// No page shows this. TypeScript compiles it to check <mailquilt-editor> and
// <mailquilt-shell> JSX props via `@mailquilt/editor/react` under strict +
// exactOptionalPropertyTypes.
import type {
  BlocksDocument,
  MailquiltEditor,
  MailquiltShell,
} from "@mailquilt/editor";
import { useRef } from "react";

const emptyEmail: BlocksDocument | null = null;
const maybeEmail: BlocksDocument | undefined = undefined;

export const ElementTypesCheck = () => {
  const editorRef = useRef<MailquiltEditor>(null);
  const shellRef = useRef<MailquiltShell>(null);
  return (
    <>
      <mailquilt-editor value={null} />
      <mailquilt-editor locale={undefined} value={emptyEmail} />
      <mailquilt-editor
        createComment={(input) => {
          void input.body;
        }}
        deleteComment={(input) => {
          void input.threadId;
        }}
        inert={undefined}
        locale="fr"
        mergeTags={[
          {
            label: undefined,
            name: "first_name",
            sample: undefined,
            unsubscribe: undefined,
          },
        ]}
        onmq-change={(event) => {
          void event.detail.document;
        }}
        onmq-error={(event) => {
          void event.detail.reason;
        }}
        onmq-presence={(event) => {
          void event.detail.mode;
        }}
        ref={editorRef}
        replyToComment={(input) => {
          void input.threadId;
        }}
        resolveComment={(input) => {
          void input.resolved;
        }}
        saveRow={(savedRow) => {
          void savedRow.name;
        }}
        strings={{ "topBar.undo": undefined }}
        theme={undefined}
        updateSyncedRow={(detail) => {
          void detail.syncedRowId;
        }}
        value={maybeEmail}
      />
      <mailquilt-shell value={null} />
      <mailquilt-shell locale={undefined} value={emptyEmail} />
      <mailquilt-shell
        actions={undefined}
        heading={undefined}
        inert={undefined}
        locale="fr"
        onmq-change={undefined}
        onmq-error={undefined}
        ref={shellRef}
        save-key={undefined}
        saveKey={undefined}
        theme={undefined}
        value={maybeEmail}
      />
      {/* @ts-expect-error An email isn't a number. */}
      <mailquilt-editor value={42} />
      {/* @ts-expect-error An email isn't a number. */}
      <mailquilt-shell value={42} />
      {/* @ts-expect-error Use onmq-change instead of React's onChange. */}
      <mailquilt-editor onChange={() => null} />
      {/* @ts-expect-error saveRow receives a SavedRow, not a number. */}
      <mailquilt-editor saveRow={(bad: number) => bad} />
      {/* @ts-expect-error locale must be a string or undefined. */}
      <mailquilt-editor locale={42} />
      {/* @ts-expect-error locale must be a string or undefined. */}
      <mailquilt-shell locale={42} />
    </>
  );
};
