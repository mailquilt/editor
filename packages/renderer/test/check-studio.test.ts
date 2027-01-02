import { createEditor, createHtmlEmail } from "@mailquilt/core";
import { describe, expect, expectTypeOf, it, vi } from "vitest";

import { checkEmail } from "../src/index.js";
import type { CheckAbortSignal, LinkChecker } from "../src/index.js";
import { checkableLinkUrls } from "../src/internal.js";
import { emailWith } from "./email-with.js";

const ready = (...blocks: Parameters<typeof emailWith>) => {
  const email = emailWith(...blocks);
  email.settings.preheader = "Spring update";
  email.settings.language = "en";
  return email;
};

describe("checkEmail() — Brand Check, Compatibility, Links & Custom Rules", () => {
  describe("brand guardrails", () => {
    it("flags off-brand colors with nearest solid brand suggestion and executable 1-click fix", async () => {
      const email = ready({
        props: {
          backgroundColor: "#d97706",
          color: "#ffffff",
          href: "https://acme.example/go",
          label: "Explore",
        },
        type: "button",
      });
      email.settings.backgroundColor = "#ffffff";

      const problems = await checkEmail(email, {
        brand: {
          colors: [
            { name: "Paper", value: "#ffffff" },
            { name: "Brand Blue", value: "#2f54eb" },
            { name: "Brand Rust", value: "#c2410c" },
            { name: "Wash", value: "rgba(47, 84, 235, 0.1)" },
          ],
        },
        html: "",
      });

      const colorProblem = problems.find(
        (item) =>
          item.code === "brand-color" && item.field === "backgroundColor"
      );
      expect(colorProblem).toBeDefined();
      expect(colorProblem?.brand).toStrictEqual({
        actual: "#d97706",
        kind: "color",
        suggested: "#c2410c",
        suggestedName: "Brand Rust",
        target: "block",
      });
      expect(colorProblem?.fix?.label).toBe("Use Brand Rust");

      // The 1-click fix command must apply cleanly and eliminate the violation.
      const editor = createEditor({ document: email });
      for (const command of colorProblem?.fix?.commands ?? []) {
        expect(editor.apply(command).ok).toBe(true);
      }
      const after = await checkEmail(editor.getDocument(), {
        brand: {
          colors: [
            { name: "Paper", value: "#ffffff" },
            { name: "Brand Blue", value: "#2f54eb" },
            { name: "Brand Rust", value: "#c2410c" },
          ],
        },
        html: "",
      });
      expect(after.filter((item) => item.code === "brand-color")).toStrictEqual(
        []
      );
    });

    it("never suggests an rgba() brand color for solid-only fields like Button backgroundColor", async () => {
      const email = ready({
        props: {
          backgroundColor: "#2f54ea",
          color: "#ffffff",
          href: "https://acme.example/go",
          label: "Explore",
        },
        type: "button",
      });
      email.settings.backgroundColor = "#ffffff";

      const problems = await checkEmail(email, {
        brand: {
          colors: [
            "rgba(47, 84, 235, 0.5)",
            "#ffffff",
            { name: "Brand Navy", value: "#1e3a8a" },
          ],
        },
        html: "",
      });

      const buttonProblem = problems.find(
        (item) => item.code === "brand-color" && item.blockId === "block-0"
      );
      expect(buttonProblem?.brand?.suggested).toBe("#1e3a8a");
    });

    it("flags unapproved fonts and generates an executable font switch command", async () => {
      const email = ready();
      email.settings.fontFamily = "Georgia, 'Times New Roman', serif";
      email.settings.style = {
        headingFontFamily: "'Courier New', Courier, monospace",
      };

      const problems = await checkEmail(email, {
        brand: {
          fonts: ["Arial, Helvetica, sans-serif"],
        },
        html: "",
      });

      const fontProblems = problems.filter(
        (item) => item.code === "brand-font"
      );
      expect(fontProblems).toHaveLength(2);
      expect(fontProblems[0]?.brand?.actual).toBe("Georgia");
      expect(fontProblems[0]?.fix?.label).toBe("Switch to Arial");

      const editor = createEditor({ document: email });
      for (const problem of fontProblems) {
        for (const command of problem.fix?.commands ?? []) {
          expect(editor.apply(command).ok).toBe(true);
        }
      }
      const after = await checkEmail(editor.getDocument(), {
        brand: { fonts: ["Arial"] },
        html: "",
      });
      expect(after.filter((item) => item.code === "brand-font")).toStrictEqual(
        []
      );
    });

    it("flags disallowed words respecting word boundaries and checks preheader", async () => {
      const email = ready({
        props: {
          content: {
            content: [
              {
                content: [
                  {
                    text: "Enjoy freedom today — 100% free guaranteed!",
                    type: "text",
                  },
                ],
                type: "paragraph",
              },
            ],
            type: "doc",
          },
        },
        type: "text",
      });
      email.settings.preheader = "Act now for our Free offer";

      const problems = await checkEmail(email, {
        brand: {
          disallowedWords: ["free", "free guaranteed"],
        },
        html: "",
      });

      const wordProblems = problems.filter(
        (item) => item.code === "brand-word"
      );
      expect(
        wordProblems.map((item) => ({
          actual: item.brand?.actual,
          field: item.field,
        }))
      ).toStrictEqual([
        { actual: "free", field: "preheader" },
        { actual: "free", field: "content" },
        { actual: "free guaranteed", field: "content" },
      ]);

      // "freedom" alone must not trigger "free".
      const clean = ready({
        props: {
          content: {
            content: [
              {
                content: [{ text: "Enjoy freedom today.", type: "text" }],
                type: "paragraph",
              },
            ],
            type: "doc",
          },
        },
        type: "text",
      });
      const cleanProblems = await checkEmail(clean, {
        brand: { disallowedWords: ["free"] },
        html: "",
      });
      expect(
        cleanProblems.filter((item) => item.code === "brand-word")
      ).toStrictEqual([]);

      // Phrases starting with a symbol followed by digits (e.g. "$100") must match even after letters.
      const digitSymbol = ready({
        props: {
          content: {
            content: [
              {
                content: [{ text: "Save USD$100 today!", type: "text" }],
                type: "paragraph",
              },
            ],
            type: "doc",
          },
        },
        type: "text",
      });
      const digitProblems = await checkEmail(digitSymbol, {
        brand: { disallowedWords: ["$100"] },
        html: "",
      });
      expect(
        digitProblems
          .filter((item) => item.code === "brand-word")
          .map((item) => item.brand?.actual)
      ).toStrictEqual(["$100"]);
    });

    it("enforces allowedLinkDomains (including subdomains) and maxHtmlKilobytes", async () => {
      const email = ready(
        {
          props: { href: "https://docs.acme.com/start", label: "Docs" },
          type: "button",
        },
        {
          props: { href: "https://bit.ly/promo", label: "Offer" },
          type: "button",
        },
        {
          props: { href: "{{unsubscribe_url}}", label: "Unsubscribe" },
          type: "button",
        }
      );

      const problems = await checkEmail(email, {
        brand: {
          allowedLinkDomains: ["acme.com"],
          maxHtmlKilobytes: 1,
        },
      });

      expect(
        problems
          .filter((item) => item.code === "brand-link-domain")
          .map((item) => item.brand?.actual)
      ).toStrictEqual(["bit.ly"]);
      expect(
        problems.some(
          (item) =>
            item.code === "html-too-large" &&
            item.message.includes("brand limit of 1 KB")
        )
      ).toBe(true);
    });

    it("reports a stricter brand HTML size limit even when HTML also exceeds 102 KB, and keeps Gmail's message at or above 102 KB", async () => {
      const email = ready({
        props: {
          content: {
            content: [
              { content: [{ text: "Hi", type: "text" }], type: "paragraph" },
            ],
            type: "doc",
          },
        },
        type: "text",
      });
      const overGmailHtml = "x".repeat(103 * 1024);

      const stricter = await checkEmail(email, {
        brand: { maxHtmlKilobytes: 80 },
        html: overGmailHtml,
      });
      expect(
        stricter
          .filter((item) => item.code === "html-too-large")
          .map((item) => item.message)
      ).toStrictEqual(["The email's HTML is over your brand limit of 80 KB."]);

      const atGmail = await checkEmail(email, {
        brand: { maxHtmlKilobytes: 102 },
        html: overGmailHtml,
      });
      expect(
        atGmail
          .filter((item) => item.code === "html-too-large")
          .map((item) => item.message)
      ).toStrictEqual([
        "The email's HTML is over 102 KB, so Gmail cuts it off and hides the rest behind a link.",
      ]);

      const looser = await checkEmail(email, {
        brand: { maxHtmlKilobytes: 150 },
        html: overGmailHtml,
      });
      expect(
        looser
          .filter((item) => item.code === "html-too-large")
          .map((item) => item.message)
      ).toStrictEqual([
        "The email's HTML is over 102 KB, so Gmail cuts it off and hides the rest behind a link.",
      ]);
    });
  });

  describe("Can I email HTML/CSS compatibility advisories", () => {
    it("stays off by default for backwards compatibility and emits advisories when enabled", async () => {
      const email = ready(
        {
          props: {
            borderRadius: 8,
            boxBackgroundColor: "rgba(47, 84, 235, 0.1)",
            content: {
              content: [
                {
                  content: [{ text: "Notice", type: "text" }],
                  type: "paragraph",
                },
              ],
              type: "doc",
            },
            showOn: "phone",
          },
          type: "text",
        },
        {
          props: {
            html: '<div style="display:flex;box-shadow:0 2px 4px #000">Flex</div>',
          },
          type: "html",
        }
      );
      email.settings.fonts = [
        {
          name: "Inter",
          url: "https://fonts.googleapis.com/css2?family=Inter",
        },
      ];
      const [firstRow] = email.rows;
      if (firstRow) {
        firstRow.props.backgroundImage = {
          url: "https://acme.example/hero.jpg",
        };
      }

      const defaultProblems = await checkEmail(email, { html: "" });
      const withCompat = await checkEmail(email, {
        compatibility: true,
        html: "",
      });
      const advisories = withCompat.filter(
        (item) => item.code === "client-compatibility"
      );
      const gmailOnly = await checkEmail(email, {
        compatibility: { clients: ["Gmail"] },
        html: "",
      });
      const gmailFeatures = gmailOnly
        .filter((item) => item.code === "client-compatibility")
        .map((item) => item.compatibility?.feature)
        .toSorted();

      expect({
        allAdvisory: advisories.every((item) => item.severity === "advisory"),
        defaultCompat: defaultProblems.filter(
          (item) => item.code === "client-compatibility"
        ),
        features: advisories
          .map((item) => item.compatibility?.feature)
          .toSorted(),
        gmailFeatures,
      }).toStrictEqual({
        allAdvisory: true,
        defaultCompat: [],
        features: [
          "background-image-fallback",
          "border-radius",
          "html-css",
          "phone-only",
          "rgba-background",
          "web-font-fallback",
        ],
        gmailFeatures: [
          "background-image-fallback",
          "html-css",
          "phone-only",
          "web-font-fallback",
        ],
      });
    });
  });

  describe("opt-in async checkLinks callback", () => {
    it("deduplicates external HTTP(S) URLs, skips merge tags, and reports broken links", async () => {
      const email = ready(
        {
          props: { href: "https://acme.example/ok", label: "Home" },
          type: "button",
        },
        {
          props: { href: "https://acme.example/missing", label: "Old page" },
          type: "button",
        },
        {
          props: { href: "https://acme.example/missing", label: "Duplicate" },
          type: "button",
        },
        {
          props: { href: "{{cta_url}}", label: "Dynamic" },
          type: "button",
        }
      );

      expect(checkableLinkUrls(email)).toStrictEqual([
        "https://acme.example/ok",
        "https://acme.example/missing",
      ]);

      const checker = vi.fn<LinkChecker>((urls) =>
        urls.map((url) =>
          url.endsWith("/missing")
            ? { ok: false, reason: "Not Found", status: 404, url }
            : { ok: true, status: 200, url }
        )
      );

      const problems = await checkEmail(email, {
        checkLinks: checker,
        html: "",
      });
      expect(checker).toHaveBeenCalledOnce();
      expect(checker.mock.calls[0]?.[0]).toStrictEqual([
        "https://acme.example/ok",
        "https://acme.example/missing",
      ]);

      const broken = problems.filter((item) => item.code === "broken-link");
      expect(broken).toHaveLength(2);
      expect(broken[0]).toMatchObject({
        blockId: "block-1",
        code: "broken-link",
        field: "href",
        link: {
          reason: "Not Found",
          status: 404,
          url: "https://acme.example/missing",
        },
      });
    });

    it("checks HTML Block accessibility (missing alt/src, vague links) and compatibility (including stripped CSS, rgba, border-radius)", async () => {
      const email = ready({
        props: {
          html: '<style>.x{color:red}</style><div style="position:fixed;box-shadow:0 2px 4px #000;background:rgba(0,0,0,0.2);border-radius:8px"><img src="https://acme.example/pic.png"><img src=""><a href="https://acme.example/go">Click here</a></div>',
        },
        type: "html",
      });

      const problems = await checkEmail(email, {
        compatibility: true,
        html: "",
      });
      expect(problems.map((p) => p.code)).toStrictEqual(
        expect.arrayContaining([
          "image-without-alt",
          "image-without-src",
          "vague-link-text",
          "client-compatibility",
        ])
      );
      const compatFeatures = problems
        .filter((p) => p.code === "client-compatibility")
        .map((p) => p.compatibility?.feature);
      expect(compatFeatures).toStrictEqual(
        expect.arrayContaining(["html-css", "rgba-background", "border-radius"])
      );
      const htmlCssNote = problems.find(
        (p) => p.compatibility?.feature === "html-css"
      )?.compatibility?.note;
      expect(htmlCssNote).toContain("box-shadow");
      expect(htmlCssNote).toContain("position");
    });

    it("extracts checkableLinkUrls using active locale overrides", () => {
      const email = ready({
        props: { href: "https://acme.example/en", label: "Read" },
        type: "button",
      });
      email.translations = {
        fr: {
          blocks: {
            "block-0": { href: "https://acme.example/fr", label: "Lire" },
          },
        },
      };
      expect(checkableLinkUrls(email)).toStrictEqual([
        "https://acme.example/en",
      ]);
      expect(checkableLinkUrls(email, { locale: "fr" })).toStrictEqual([
        "https://acme.example/fr",
      ]);
    });

    it("aborts cleanly when signal is already aborted", async () => {
      const email = ready({
        props: { href: "https://acme.example/ok", label: "Home" },
        type: "button",
      });
      const controller = new AbortController();
      controller.abort(new Error("Cancelled by user"));
      const checker = vi.fn<LinkChecker>(() => []);

      await expect(
        checkEmail(email, {
          checkLinks: checker,
          html: "",
          signal: controller.signal,
        })
      ).rejects.toThrow("Cancelled by user");
      expect(checker).not.toHaveBeenCalled();
    });

    it("types CheckAbortSignal as standard AbortSignal when the runtime provides one", async () => {
      expectTypeOf<CheckAbortSignal>().toExtend<AbortSignal>();
      expectTypeOf<AbortSignal>().toExtend<CheckAbortSignal>();

      const email = ready({
        props: { href: "https://acme.example/ok", label: "Home" },
        type: "button",
      });
      const controller = new AbortController();
      let received: AbortSignal | undefined;
      const checker: LinkChecker = (urls, { signal }) => {
        received = signal;
        return urls.map((url) => ({ ok: true, status: 200, url }));
      };

      const problems = await checkEmail(email, {
        checkLinks: checker,
        html: "",
        signal: controller.signal,
      });
      expect(problems).toStrictEqual([]);
      expect(received).toBe(controller.signal);
    });
  });

  describe("custom host rules", () => {
    it("runs sync and async rules with customCode, advisory severity, and 1-click fix", async () => {
      const email = ready({
        props: {
          content: {
            content: [
              {
                content: [{ text: "Quarterly update", type: "text" }],
                type: "paragraph",
              },
            ],
            type: "doc",
          },
        },
        type: "text",
      });

      const problems = await checkEmail(email, {
        html: "",
        rules: [
          ({ document }) => [
            {
              code: "require-utm",
              fix: {
                commands: [
                  {
                    settings: { preheader: "Quarterly update — Q4" },
                    type: "updateEmailSettings",
                  },
                ],
                label: "Add Q4 tag",
              },
              message: `Email v${document.version} is missing campaign UTM parameters.`,
              title: "Missing UTM tracking",
            },
          ],
          ({ text }) =>
            Promise.resolve(
              text.includes("Quarterly")
                ? [
                    {
                      code: "long-copy-note",
                      message: "Consider adding an executive summary.",
                      severity: "advisory" as const,
                      title: "Editorial note",
                    },
                  ]
                : []
            ),
        ],
      });

      const custom = problems.filter((item) => item.code === "custom-rule");
      expect(custom).toHaveLength(2);
      expect(custom[0]).toMatchObject({
        code: "custom-rule",
        customCode: "require-utm",
        fix: { label: "Add Q4 tag" },
        title: "Missing UTM tracking",
      });
      expect(custom[1]).toMatchObject({
        code: "custom-rule",
        customCode: "long-copy-note",
        severity: "advisory",
        title: "Editorial note",
      });
    });
  });

  describe("Tier 2 email QA checks", () => {
    it("detects malformed merge tags, placeholder links, multilingual vague links, and subject issues", async () => {
      const email = ready(
        {
          props: {
            content: {
              content: [
                {
                  content: [
                    { text: "Hi {{first_name}, welcome!", type: "text" },
                  ],
                  type: "paragraph",
                },
              ],
              type: "doc",
            },
          },
          type: "text",
        },
        {
          props: { href: "http://localhost:3000/deals", label: "Cliquez ici" },
          type: "button",
        },
        {
          props: {
            html: '<a href="#">こちら</a>',
          },
          type: "html",
        }
      );

      const problems = await checkEmail(email, {
        brand: { disallowedWords: ["urgent"] },
        html: "",
        mergeTags: [{ name: "first_name" }],
        subject: "Urgent update for {{missing_tag}} and {{broken_tag}",
      });

      expect(
        problems.filter((item) => item.code === "malformed-merge-tag")
      ).toMatchObject([
        { code: "malformed-merge-tag", field: "subject" },
        { blockId: "block-0", code: "malformed-merge-tag", field: "content" },
      ]);
      expect(
        problems.some(
          (item) =>
            item.code === "unknown-merge-tag" &&
            item.field === "subject" &&
            item.mergeTag === "missing_tag"
        )
      ).toBe(true);
      expect(
        problems.some(
          (item) =>
            item.code === "brand-word" &&
            item.field === "subject" &&
            item.brand?.actual === "urgent"
        )
      ).toBe(true);
      expect(
        problems.filter((item) => item.code === "placeholder-link")
      ).toHaveLength(2);
      expect(
        problems
          .filter((item) => item.code === "vague-link-text")
          .map((item) => item.linkText)
      ).toStrictEqual(["Cliquez ici", "こちら"]);
    });

    it("checks custom plainText for emptiness and missing unsubscribe tag", async () => {
      const emptyPlain = ready({
        props: { href: "{{unsubscribe_url}}", label: "Unsubscribe" },
        type: "button",
      });
      emptyPlain.settings.plainText = "   ";
      const emptyProblems = await checkEmail(emptyPlain, {
        html: "",
        mergeTags: [{ name: "unsubscribe_url", unsubscribe: true }],
      });
      expect(
        emptyProblems.some(
          (item) =>
            item.code === "empty-plain-text" && item.field === "plainText"
        )
      ).toBe(true);

      const missingUnsubPlain = ready({
        props: { href: "{{unsubscribe_url}}", label: "Unsubscribe" },
        type: "button",
      });
      missingUnsubPlain.settings.plainText = "Hello! Thanks for reading.";
      const unsubProblems = await checkEmail(missingUnsubPlain, {
        html: "",
        mergeTags: [{ name: "unsubscribe_url", unsubscribe: true }],
      });
      expect(
        unsubProblems.some(
          (item) =>
            item.code === "no-unsubscribe-link" && item.field === "plainText"
        )
      ).toBe(true);
    });

    it("flags dynamic loops and multi-rule conditions unsupported by Mailchimp syntax", async () => {
      const email = ready({
        props: {
          content: {
            content: [
              {
                content: [{ text: "Item {{item.name}}", type: "text" }],
                type: "paragraph",
              },
            ],
            type: "doc",
          },
        },
        type: "text",
      });
      const [row] = email.rows;
      if (row) {
        row.props.loop = { collection: "items", itemAlias: "item" };
        row.props.condition = {
          match: "all",
          rules: [
            { field: "tier", operator: "equals", value: "pro" },
            { field: "region", operator: "contains", value: "EU" },
          ],
        };
      }

      const mailchimpProblems = await checkEmail(email, {
        html: "",
        mergeTagSyntax: "mailchimp",
      });
      expect(
        mailchimpProblems
          .filter((item) => item.code === "unsupported-dynamic-syntax")
          .map((item) => item.field)
      ).toStrictEqual(["loop", "condition"]);

      const liquidProblems = await checkEmail(email, {
        html: "",
        mergeTagSyntax: "liquid",
      });
      expect(
        liquidProblems.filter(
          (item) => item.code === "unsupported-dynamic-syntax"
        )
      ).toStrictEqual([]);
    });

    it("emits new compatibility advisories for image format, http images, width, small font, shorteners, dark-mode contrast, heading hierarchy, and Gmail 85 KB buffer", async () => {
      const email = ready(
        {
          props: {
            content: {
              content: [
                {
                  content: [{ text: "Main title", type: "text" }],
                  type: "paragraph",
                },
              ],
              type: "doc",
            },
            level: 1,
          },
          type: "heading",
        },
        {
          props: {
            content: {
              content: [
                {
                  content: [{ text: "Skipped subhead", type: "text" }],
                  type: "paragraph",
                },
              ],
              type: "doc",
            },
            level: 3,
          },
          type: "heading",
        },
        {
          props: {
            alt: "Logo",
            src: "http://acme.example/logo.svg",
          },
          type: "image",
        },
        {
          props: {
            content: {
              content: [
                {
                  content: [{ text: "Fine print", type: "text" }],
                  type: "paragraph",
                },
              ],
              type: "doc",
            },
            fontSize: 11,
          },
          type: "text",
        },
        {
          props: {
            backgroundColor: "#f97316",
            color: "#14161a",
            href: "https://bit.ly/spring-sale",
            label: "Shop the collection",
          },
          type: "button",
        }
      );
      email.settings.width = 760;

      const paddedHtml = `<html><body>${"a".repeat(88 * 1024)}</body></html>`;
      const problems = await checkEmail(email, {
        compatibility: true,
        html: paddedHtml,
      });
      const features = problems
        .filter((item) => item.code === "client-compatibility")
        .map((item) => item.compatibility?.feature);

      expect(features).toStrictEqual(
        expect.arrayContaining([
          "email-too-wide",
          "image-format",
          "insecure-image",
          "small-font-size",
          "url-shortener",
          "dark-mode-contrast",
          "heading-hierarchy",
          "gmail-size-warning",
        ])
      );
    });

    it("does not emit false rgba-background on composited page/emailStyle/row backgrounds or match data-src/data-href attributes", async () => {
      const email = ready({
        props: {
          html: '<img data-src="https://bad.example/x.webp" src="https://ok.example/a.png" alt="Ok" width="100"><a data-href="http://localhost:3000" href="https://ok.example/go">Read more about updates</a>',
        },
        type: "html",
      });
      email.settings.backgroundColor = "rgba(240, 240, 240, 0.5)";
      email.settings.style = {
        emailBackgroundColor: "rgba(255, 255, 255, 0.8)",
      };
      const [firstRow] = email.rows;
      if (firstRow) {
        firstRow.props.backgroundColor = "rgba(200, 200, 200, 0.5)";
      }

      const problems = await checkEmail(email, { compatibility: true });
      const codes = problems.map((p) => p.code);
      const features = problems
        .filter((p) => p.code === "client-compatibility")
        .map((p) => p.compatibility?.feature);

      expect({
        hasPlaceholder: codes.includes("placeholder-link"),
        hasRgba: features.includes("rgba-background"),
      }).toStrictEqual({
        hasPlaceholder: false,
        hasRgba: false,
      });

      const htmlDoc = createHtmlEmail({
        html: '<html lang="en"><body><table data-role="presentation"><tr><td><img data-src="https://bad.example/x.webp" src="https://ok.example/a.png" alt="Ok" data-width="100" /></td></tr></table></body></html>',
        settings: { language: "en", preheader: "Test" },
      });
      const htmlDocAllProblems = await checkEmail(htmlDoc, {
        compatibility: true,
      });
      const htmlDocProblems = htmlDocAllProblems.filter(
        (p) => p.code === "client-compatibility"
      );

      expect({
        hasImageFormat: htmlDocProblems.some(
          (p) => p.compatibility?.feature === "image-format"
        ),
        hasMissingRole: htmlDocProblems.some((p) =>
          p.message.includes('role="presentation"')
        ),
        hasMissingWidth: htmlDocProblems.some((p) =>
          p.message.includes("width attribute")
        ),
      }).toStrictEqual({
        hasImageFormat: false,
        hasMissingRole: true,
        hasMissingWidth: true,
      });
    });

    it("checks brand disallowed words only on visible copy (not RichText AST keys or URLs) and includes html/custom blocks", async () => {
      const email = ready(
        {
          props: {
            content: {
              content: [
                {
                  content: [
                    {
                      marks: [
                        {
                          attrs: { href: "https://example.com/promo-url" },
                          type: "link",
                        },
                      ],
                      text: "Friendly update",
                      type: "text",
                    },
                  ],
                  type: "paragraph",
                },
              ],
              type: "doc",
            },
          },
          type: "text",
        },
        {
          props: { html: "<p>Hidden html-banned-phrase</p>" },
          type: "html",
        }
      );

      const problems = await checkEmail(email, {
        brand: {
          disallowedWords: ["paragraph", "promo-url", "html-banned-phrase"],
        },
        html: "",
      });
      const words = problems
        .filter((p) => p.code === "brand-word")
        .map((p) => p.brand?.actual);

      expect(words).toStrictEqual(["html-banned-phrase"]);
    });

    it("catches unclosed and unopened Merge Tag braces while ignoring JSON-LD script blocks", async () => {
      const email = ready(
        {
          props: {
            content: {
              content: [
                {
                  content: [{ text: "Hi {{first_name", type: "text" }],
                  type: "paragraph",
                },
              ],
              type: "doc",
            },
          },
          type: "text",
        },
        {
          props: {
            content: {
              content: [
                {
                  content: [{ text: "Bye last_name}}", type: "text" }],
                  type: "paragraph",
                },
              ],
              type: "doc",
            },
          },
          type: "text",
        },
        {
          props: {
            html: '<script type="application/ld+json">{"a":{"b":1}}</script><p>Safe</p>',
          },
          type: "html",
        }
      );
      const problems = await checkEmail(email, { html: "" });
      const malformed = problems.filter(
        (p) => p.code === "malformed-merge-tag"
      );
      expect(malformed).toHaveLength(2);
    });
  });
});
