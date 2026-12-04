/** Gmail clips emails larger than 102 KB. */
export const GMAIL_CLIP_BYTES = 102 * 1024;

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
