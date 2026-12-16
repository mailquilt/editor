/** Gmail clips emails larger than 102 KB. */
export const GMAIL_CLIP_BYTES = 102 * 1024;

/** The size of `text` in UTF-8 bytes, without relying on DOM/Node globals. */
export const utf8Bytes = (text: string) => {
  let bytes = 0;
  for (const character of text) {
    const code = character.codePointAt(0) as number;
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x8_00) {
      bytes += 2;
    } else if (code < 0x1_00_00) {
      bytes += 3;
    } else {
      bytes += 4;
    }
  }
  return bytes;
};

/**
 * Bytes in KB, as Gmail counts them, to one decimal that never crosses its
 * cut-off: an email over it shows more than 102, and one under it, less.
 */
export const gmailKilobytes = (bytes: number) => {
  const tenths = (bytes * 10) / 1024;
  return (
    (bytes > GMAIL_CLIP_BYTES ? Math.ceil(tenths) : Math.floor(tenths)) / 10
  );
};
