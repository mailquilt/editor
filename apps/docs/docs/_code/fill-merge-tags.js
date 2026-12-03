/** A single-line Merge Tag, such as `{{first_name}}`, without markup inside it. */
const MERGE_TAG = /\{\{(?<name>[^{}<>\r\n\u2028\u2029]+)\}\}/gu;

/** So a value can't add markup, or end the link or image URL it's in. */
const escapeHtml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const replaceMergeTags = (input, values, format) => {
  const missing = new Set();
  const filled = input.replaceAll(MERGE_TAG, (tag, name) => {
    const key = name.trim();
    const value = Object.hasOwn(values, key) ? values[key] : undefined;
    if (value === undefined || value === null) {
      missing.add(tag);
      return tag;
    }
    return format(value);
  });
  if (missing.size > 0) {
    throw new Error(`No value for ${[...missing].join(", ")}`);
  }
  return filled;
};

/**
 * Fills each Merge Tag in an email's HTML with its escaped value from
 * `values`, keyed by the tag's name, such as `{ first_name: "Ada" }`. Throws
 * if a tag has no value, and names the tags. A value of `undefined` or `null`
 * counts as none, so give `""` to fill a tag with nothing.
 */
export const fillMergeTags = (html, values) =>
  replaceMergeTags(html, values, escapeHtml);

/**
 * Fills each Merge Tag in an email's plain text with its raw value from
 * `values`, without HTML escaping, for the text body beside the HTML.
 */
export const fillTextMergeTags = (text, values) =>
  replaceMergeTags(text, values, String);
