// No page shows this. TypeScript compiles it to check <MailQuilt> and
// <MailQuiltShell> JSX props under strict + exactOptionalPropertyTypes.
import { MailQuilt, MailQuiltShell } from "@mailquilt/react";
import type { BlocksDocument } from "@mailquilt/react";

const emptyEmail: BlocksDocument | null = null;
const maybeEmail: BlocksDocument | undefined = undefined;

export const ElementTypesCheck = () => (
  <>
    <MailQuilt value={null} />
    <MailQuilt value={emptyEmail} />
    <MailQuilt
      inert={undefined}
      mergeTags={[
        {
          label: undefined,
          name: "first_name",
          sample: undefined,
          unsubscribe: undefined,
        },
      ]}
      onChange={undefined}
      onError={undefined}
      ref={undefined}
      strings={{ "topBar.undo": undefined }}
      theme={undefined}
      value={maybeEmail}
    />
    <MailQuiltShell value={null} />
    <MailQuiltShell value={emptyEmail} />
    <MailQuiltShell
      actions={undefined}
      heading={undefined}
      inert={undefined}
      onChange={undefined}
      onError={undefined}
      ref={undefined}
      saveKey={undefined}
      theme={undefined}
      value={maybeEmail}
    />
    {/* @ts-expect-error An email isn't a number. */}
    <MailQuilt value={42} />
    {/* @ts-expect-error An email isn't a number. */}
    <MailQuiltShell value={42} />
  </>
);
