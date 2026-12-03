import { describe, expect, it } from "vitest";

import { isAllowedLinkEntry, linkFilledIn, linkToSave } from "../src/links.js";

describe("the link a link field saves", () => {
  it("adds https:// to an address typed without a scheme", () => {
    expect(linkToSave("northbound.co/guji?u=1#top")).toBe(
      "https://northbound.co/guji?u=1#top"
    );
  });

  it("adds https:// to an IDN with combining marks", () => {
    expect(linkToSave("example.भारत")).toBe("https://example.भारत");
    expect(linkToSave("เว็บไซต์.ไทย/หน้า")).toBe("https://เว็บไซต์.ไทย/หน้า");
  });

  it("adds https:// to an address with a valid port up to 65535", () => {
    expect(linkToSave("shop.example.com:8080")).toBe(
      "https://shop.example.com:8080"
    );
    expect(linkToSave("shop.example.com:65535")).toBe(
      "https://shop.example.com:65535"
    );
  });

  it("leaves an address with an out-of-range port without https://", () => {
    expect(linkToSave("shop.example.com:65536")).toBe("shop.example.com:65536");
    expect(linkToSave("shop.example.com:99999")).toBe("shop.example.com:99999");
  });

  it("adds https:// when a colon with digits appears in the path", () => {
    expect(linkToSave("example.com/a:99999")).toBe(
      "https://example.com/a:99999"
    );
  });

  it("adds mailto: to an email address, including an IDN with combining marks", () => {
    expect(linkToSave("ana@northbound.co")).toBe("mailto:ana@northbound.co");
    expect(linkToSave("ana@example.भारत")).toBe("mailto:ana@example.भारत");
    expect(linkToSave("info@เว็บไซต์.ไทย")).toBe("mailto:info@เว็บไซต์.ไทย");
  });

  it("keeps a Merge Tag as it's typed", () => {
    expect(linkToSave("{{cta_url}}")).toBe("{{cta_url}}");
  });

  it("keeps an address with a Merge Tag in its path", () => {
    expect(linkToSave("northbound.co/{{product}}")).toBe(
      "https://northbound.co/{{product}}"
    );
  });

  it.each(["https://northbound.co", "HTTP://northbound.co", "tel:+15551234"])(
    "keeps %s, which has a scheme",
    (href) => {
      expect(linkToSave(href)).toBe(href);
    }
  );

  // Left for core to refuse, with the field's error.
  it.each([
    // oxlint-disable-next-line eslint/no-script-url -- This is what core refuses.
    ["a scheme core doesn't take", "javascript:alert(1)"],
    ["what isn't an address", "northbound guji"],
    ["a word with no domain", "guji"],
    ["a protocol-relative URL", "//northbound.co"],
  ])("keeps %s as it's typed", (_, typed) => {
    expect(linkToSave(typed)).toBe(typed);
  });
});

describe("the link a link field says it will save", () => {
  it.each([
    ["a bare domain", " northbound.co ", "https://northbound.co"],
    ["an IDN domain", "example.भारत", "https://example.भारत"],
    ["an email address", "ana@northbound.co", "mailto:ana@northbound.co"],
  ])("fills in %s", (_, typed, href) => {
    expect(linkFilledIn(typed)).toBe(href);
  });

  it.each([
    ["nothing typed", undefined],
    ["a link as it is", "https://northbound.co"],
    ["an address with a port over 65535", "shop.example.com:65536"],
    ["a URL with a port over 65535", "https://shop.example.com:65536"],
  ])("says nothing for %s", (_, typed) => {
    expect(linkFilledIn(typed)).toBeUndefined();
  });
});

describe("whether a typed link entry can be saved", () => {
  it.each([
    "https://shop.example.com:65535",
    "http://localhost:3000/test",
    "https://example.com/a:99999",
    String.raw`https://example.com\offers:99999`,
    "https://user:99999@example.com/path",
    "https://[2001:db8::1]:65535/a",
    "mailto:ana@example.com",
    "{{cta_url}}",
  ])("accepts %s", (href) => {
    expect(isAllowedLinkEntry(href)).toBeTruthy();
  });

  it.each([
    "https://shop.example.com:65536",
    "https:/shop.example.com:65536",
    "https:///shop.example.com:65536",
    String.raw`https:\shop.example.com:65536`,
    "http://shop.example.com:99999/shop",
    "https://[2001:db8::1]:65536",
    "shop.example.com:65536",
    "example.भारत",
  ])("refuses %s", (href) => {
    expect(isAllowedLinkEntry(href)).toBeFalsy();
  });
});
