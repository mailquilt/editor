// Checked by the type check only: public prop, Command and Operation types
// are strict, without falling back to loose records or string block types.
import type {
  BackgroundImage,
  Block,
  Column,
  ColumnProps,
  Command,
  EmailSettings,
  NewBlock,
  Operation,
  Row,
  RowProps,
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
