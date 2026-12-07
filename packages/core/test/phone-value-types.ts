// Checked by the type check only: a Phone font size and an Image's Phone
// width are in the types hosts read, not only accepted when an email loads.
import type { Block } from "../src/index.js";

export const textOnPhone = {
  align: "center",
  fontSize: 14,
} satisfies NonNullable<Extract<Block, { type: "text" }>["props"]["phone"]>;

export const imageOnPhone = {
  align: "left",
  width: 120,
} satisfies NonNullable<Extract<Block, { type: "image" }>["props"]["phone"]>;

export const spacerOnPhone = {
  height: 16,
} satisfies NonNullable<Extract<Block, { type: "spacer" }>["props"]["phone"]>;

export const videoOnPhone = {
  fontSize: 14,
} satisfies NonNullable<Extract<Block, { type: "video" }>["props"]["phone"]>;
