import { describe, expect, it } from "vitest";

import { refusalMessage, renderRefusalNotice } from "../src/refusal-notice.js";
import type { PasteRefusal } from "../src/refusal-notice.js";
import { STRINGS } from "../src/strings.js";
import type { MailQuiltStrings } from "../src/strings.js";
import { createText } from "../src/text.js";

const NOOP = () => {};

const stringsOf = (template: unknown): string => {
  if (typeof template === "string") {
    return template;
  }
  if (typeof template !== "object" || template === null) {
    return "";
  }
  const { strings = [], values = [] } = template as {
    strings?: readonly string[];
    values?: readonly unknown[];
  };
  return strings.reduce(
    (acc, part, index) => acc + part + stringsOf(values[index]),
    ""
  );
};

describe(renderRefusalNotice, () => {
  const text = createText(() => ({}));

  it("omits role='status' for both card and inline variants so pre-mounted status regions own announcements", () => {
    for (const variant of ["card", "inline"] as const) {
      const rendered = stringsOf(
        renderRefusalNotice({
          message: "Nope",
          onClose: NOOP,
          text,
          variant,
        })
      );
      expect(rendered).not.toContain('role="status"');
      expect(rendered).toContain(`refusal-notice ${variant}`);
    }
  });
});

describe(refusalMessage, () => {
  const text = createText(() => ({}));

  it("formats every paste refusal from the editor strings", () => {
    const keys: readonly PasteRefusal[] = [
      "paste.notCopied",
      "paste.newerVersion",
      "paste.invalid",
      "paste.nothing",
      "paste.noUploads",
      "paste.notAllowed",
    ];
    expect(keys.map((key) => refusalMessage(key, text))).toStrictEqual(
      keys.map((key) => STRINGS[key])
    );
  });

  it("formats single and multiple rejected file names with Intl.ListFormat and host strings", () => {
    expect(refusalMessage({ files: ["logo.svg"] }, text)).toBe(
      "logo.svg: Use a PNG, JPEG or GIF image."
    );
    expect(refusalMessage({ files: ["a.svg", "b.pdf"] }, text)).toBe(
      "a.svg and b.pdf: Use a PNG, JPEG or GIF image."
    );

    const frStrings: MailQuiltStrings = {
      language: "fr",
      "upload.ofFiles": "{files} — {message}",
      "upload.wrongType": "Format refusé.",
    };
    expect(
      refusalMessage(
        { files: ["a.svg", "b.pdf"] },
        createText(() => frStrings)
      )
    ).toBe("a.svg et b.pdf — Format refusé.");
  });
});
