// No page shows this. TypeScript compiles it to check <mail-quilt> and
// <mail-quilt-shell> JSX props via `@mailquilt/editor/react` under strict +
// exactOptionalPropertyTypes.
import type {
  BlocksDocument,
  MailQuilt,
  MailQuiltShell,
} from "@mailquilt/editor";
import { useRef } from "react";

const emptyEmail: BlocksDocument | null = null;
const maybeEmail: BlocksDocument | undefined = undefined;

export const ElementTypesCheck = () => {
  const editorRef = useRef<MailQuilt>(null);
  const shellRef = useRef<MailQuiltShell>(null);
  return (
    <>
      <mail-quilt value={null} />
      <mail-quilt value={emptyEmail} />
      <mail-quilt
        createComment={(input) => {
          void input.body;
        }}
        deleteComment={(input) => {
          void input.threadId;
        }}
        inert={undefined}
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
      <mail-quilt-shell value={null} />
      <mail-quilt-shell value={emptyEmail} />
      <mail-quilt-shell
        actions={undefined}
        heading={undefined}
        inert={undefined}
        onmq-change={undefined}
        onmq-error={undefined}
        ref={shellRef}
        save-key={undefined}
        saveKey={undefined}
        theme={undefined}
        value={maybeEmail}
      />
      {/* @ts-expect-error An email isn't a number. */}
      <mail-quilt value={42} />
      {/* @ts-expect-error An email isn't a number. */}
      <mail-quilt-shell value={42} />
      {/* @ts-expect-error Use onmq-change instead of React's onChange. */}
      <mail-quilt onChange={() => null} />
      {/* @ts-expect-error saveRow receives a SavedRow, not a number. */}
      <mail-quilt saveRow={(bad: number) => bad} />
    </>
  );
};
