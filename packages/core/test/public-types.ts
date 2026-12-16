// Checked by the type check only: public prop, Command and Operation types
// are strict, without falling back to loose records or string block types.
import type {
  BackgroundImage,
  Block,
  BlockOf,
  ButtonBlockProps,
  Column,
  ColumnProps,
  Command,
  EmailSettings,
  HeadingBlockProps,
  HtmlCommand,
  LoadErrorCode,
  NewBlock,
  Operation,
  Row,
  RowProps,
} from "../src/index.js";
import {
  createEmail,
  getBlockFieldSpecs,
  headingText,
  MailquiltError,
  resolveBlockStyle,
  richText,
} from "../src/index.js";

export const bgImage: BackgroundImage = {
  position: "center",
  repeat: "no-repeat",
  size: "cover",
  url: "https://cdn.example/bg.png",
};

export const rowProps: RowProps = {
  backgroundColor: "#ffffff",
  backgroundImage: bgImage,
  paddingTop: 16,
  reverseOnPhone: true,
  stackOnPhone: false,
};

export const columnProps: ColumnProps = {
  backgroundColor: "#f4f4f5",
  backgroundImage: bgImage,
  borderWidth: 1,
  verticalAlign: "middle",
};

export const rowPropCheck = (row: Row): RowProps => row.props;
export const columnPropCheck = (column: Column): ColumnProps => column.props;

// @ts-expect-error A Row prop must match RowProps, not arbitrary keys.
export const badRowProp: Row["props"] = { unknownKey: true };

// @ts-expect-error A Row's backgroundColor is a string, not a number.
export const badRowColor: Row["props"] = { backgroundColor: 123 };

// @ts-expect-error A Column's verticalAlign is "top", "middle" or "bottom".
export const badColumnAlign: Column["props"] = { verticalAlign: "center" };

export const validInsertBlock: Command = {
  blockType: "image",
  columnId: "c1",
  index: 0,
  type: "insertBlock",
};

export const validNewBlock: NewBlock = {
  props: { label: "Buy" },
  type: "button",
};

export const badInsertBlock: Command = {
  // @ts-expect-error A misspelled BlockType must fail type-checking.
  blockType: "imgae",
  columnId: "c1",
  index: 0,
  type: "insertBlock",
};

export const badInsertInNewRow: Command = {
  // @ts-expect-error A misspelled BlockType must fail type-checking.
  blockType: "imgae",
  rowIndex: 0,
  type: "insertBlockInNewRow",
};

export const badNewBlock: NewBlock = {
  // @ts-expect-error A misspelled BlockType must fail type-checking.
  type: "imgae",
};

export const badButtonInsertProps: Command = {
  blockType: "button",
  columnId: "c1",
  index: 0,
  // @ts-expect-error Unknown property on ButtonBlockProps must fail type-checking.
  props: { label: "Go", nonexistent: 123 },
  type: "insertBlock",
};

export const validNullableUpdate: Command = {
  settings: { language: "en", preheader: null },
  type: "updateEmailSettings",
};

export const badEmailSettingsUpdate: Command = {
  // @ts-expect-error Unknown property on EmailSettings must fail type-checking.
  settings: { nonexistent: true },
  type: "updateEmailSettings",
};

export const validHtmlSettingsUpdate: HtmlCommand = {
  settings: { preheader: null },
  type: "updateHtmlSettings",
};

export const buttonBlockNarrow = (block: BlockOf<"button">): ButtonBlockProps =>
  block.props;

export const headingInsert: Command = {
  blockType: "heading",
  props: {
    content: headingText("Hi {{first_name}}"),
    level: 1,
  } satisfies HeadingBlockProps,
  rowIndex: 0,
  type: "insertBlockInNewRow",
};

export const textInsert: Command = {
  blockType: "text",
  props: { content: richText("Hello\n\nWorld") },
  rowIndex: 0,
  type: "insertBlockInNewRow",
};

export const emptyStarter = createEmail({
  empty: true,
  settings: { language: "en" },
});

export const typedError = new MailquiltError(
  "unsupported-version" satisfies LoadErrorCode,
  "Too new"
);

export const readSetProps = (operation: Operation) => {
  if (operation.type !== "setProps") {
    return;
  }
  if ("emailSettings" in operation) {
    const next: EmailSettings = operation.props;
    const prev: EmailSettings = operation.previousProps;
    // @ts-expect-error EmailSettings has no stackOnPhone field.
    const invalid: boolean | undefined = operation.props.stackOnPhone;
    return [next, prev, invalid];
  }
  if ("rowId" in operation) {
    const next: Row["props"] = operation.props;
    const prev: Row["props"] = operation.previousProps;
    // @ts-expect-error RowProps has no verticalAlign field.
    const invalid: string | undefined = operation.props.verticalAlign;
    return [next, prev, invalid];
  }
  if ("columnId" in operation) {
    const next: Column["props"] = operation.props;
    const prev: Column["props"] = operation.previousProps;
    // @ts-expect-error ColumnProps has no stackOnPhone field.
    const invalid: boolean | undefined = operation.props.stackOnPhone;
    return [next, prev, invalid];
  }
  const next: Block["props"] = operation.props;
  const prev: Block["props"] = operation.previousProps;
  // @ts-expect-error Block props cannot be assigned to EmailSettings.
  const invalid: EmailSettings = operation.props;
  return [next, prev, invalid];
};

export const validButtonSpecs = getBlockFieldSpecs({
  props: { label: "Buy" },
  type: "button",
});

export const badButtonSpecs = getBlockFieldSpecs({
  // @ts-expect-error Mismatched Block type and props must fail type-checking.
  props: { height: 24 },
  type: "button",
});

export const badButtonStyle = resolveBlockStyle({
  // @ts-expect-error Mismatched Block type and props must fail type-checking.
  props: { height: 24 },
  type: "button",
});
