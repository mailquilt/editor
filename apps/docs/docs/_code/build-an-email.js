import { createEditor, createEmail } from "@mailquilt/core";

const doc = (content) => ({
  content: [{ content, type: "paragraph" }],
  type: "doc",
});

// A new email has one Row, one Column and one empty Text Block.
const editor = createEditor({ document: createEmail() });
const [firstRow] = editor.getDocument().rows;
const [textBlock] = firstRow.columns[0].blocks;

editor.apply({
  blockId: textBlock.id,
  props: {
    content: doc([
      { text: "Hi ", type: "text" },
      { attrs: { name: "first_name" }, type: "mergeTag" },
      { text: ", your order has shipped.", type: "text" },
    ]),
  },
  type: "updateBlockProps",
});

// A Command that adds a Block can give it its content too.
editor.apply({
  blockType: "heading",
  props: { content: doc([{ text: "On its way", type: "text" }]), level: 1 },
  rowIndex: 0,
  type: "insertBlockInNewRow",
});

// A Command the email can't take is refused, and the email stays as it was.
export const refused = editor.apply({
  blockId: textBlock.id,
  props: { color: "not a color" },
  type: "updateBlockProps",
});
console.log(refused.ok, refused.code, refused.reason);

export const email = editor.getDocument();
