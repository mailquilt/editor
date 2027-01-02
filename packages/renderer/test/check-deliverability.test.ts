import { createHtmlEmail } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import { checkEmail } from "../src/index.js";
import type { Problem } from "../src/index.js";
import { emailWith } from "./email-with.js";

const ready = (...blocks: Parameters<typeof emailWith>) => {
  const email = emailWith(...blocks);
  email.settings.preheader = "Spring update";
  email.settings.language = "en";
  return email;
};

const textBlock = (text: string) => ({
  props: {
    content: {
      content: [{ content: [{ text, type: "text" }], type: "paragraph" }],
      type: "doc",
    },
  },
  type: "text" as const,
});

const deliverabilityCodes = (problems: readonly Problem[]) =>
  problems
    .filter(
      (item) =>
        item.code === "custom-rule" &&
        item.customCode?.startsWith("deliverability-")
    )
    .map((item) => item.customCode);

describe("checkEmail() — extensibility & opt-in deliverability", () => {
  describe("disabledChecks", () => {
    it("filters built-in checks without suppressing host-supplied rules", async () => {
      const email = ready(textBlock("News"));
      const html = "x".repeat(102 * 1024 + 10);

      const defaultProblems = await checkEmail(email, { html });
      expect(defaultProblems.map((p) => p.code)).toStrictEqual([
        "html-too-large",
      ]);

      const filtered = await checkEmail(email, {
        disabledChecks: ["html-too-large"],
        html,
        rules: [
          () => [
            {
              code: "html-too-large",
              message: "Custom ESP size rule still runs.",
            },
          ],
        ],
      });
      expect(filtered).toStrictEqual([
        {
          code: "html-too-large",
          message: "Custom ESP size rule still runs.",
        },
      ]);
    });

    it("suppresses built-in checks on HtmlDocuments without hiding host rules", async () => {
      const doc = createHtmlEmail({
        html: '<html lang="en"><body><p>Hello</p></body></html>',
      });

      const problems = await checkEmail(doc, {
        disabledChecks: ["empty-preheader", "custom-rule"],
        rules: [() => [{ code: "host-note", message: "Keep me" }]],
      });
      expect(problems).toStrictEqual([
        {
          code: "custom-rule",
          customCode: "host-note",
          message: "Keep me",
        },
      ]);
    });
  });

  describe("trackingOverhead", () => {
    it("leaves size untouched when omitted and adds finite non-negative overhead when provided", async () => {
      const email = ready(
        {
          props: { href: "https://acme.example/one", label: "One" },
          type: "button",
        },
        {
          props: { href: "https://acme.example/two", label: "Two" },
          type: "button",
        }
      );
      const html = "a".repeat(102 * 1024 - 1000);

      await expect(checkEmail(email, { html })).resolves.toStrictEqual([]);

      // 2 document links * 400 + 150 pixel + 100 footer = 1050 bytes -> exceeds 102 KB.
      const over = await checkEmail(email, {
        html,
        trackingOverhead: {
          bytesPerTrackedLink: 400,
          footerBytes: 100,
          openPixelBytes: 150,
        },
      });
      expect(over).toStrictEqual([
        expect.objectContaining({
          code: "html-too-large",
          message: expect.stringContaining("tracking overhead"),
        }),
      ]);

      // Negative and non-finite values are ignored.
      const ignored = await checkEmail(email, {
        html,
        trackingOverhead: {
          bytesPerTrackedLink: -500,
          footerBytes: Number.NaN,
          openPixelBytes: Number.POSITIVE_INFINITY,
        },
      });
      expect(ignored).toStrictEqual([]);
    });

    it("counts rendered http(s) anchors in HTML while ignoring mailto, tel, and merge-tag URLs", async () => {
      const doc = createHtmlEmail({
        html: '<html lang="en"><body><p>Body</p></body></html>',
        settings: { language: "en", preheader: "Ready" },
      });
      const base =
        '<html lang="en"><body>' +
        '<a href="https://acme.example/1">One</a>' +
        '<a href="http://acme.example/2">Two</a>' +
        '<a href="mailto:hi@acme.example">Mail</a>' +
        '<a href="tel:+15550100">Call</a>' +
        '<a href="{{unsubscribe_url}}">Unsub</a>' +
        "</body></html>";
      const padding = "x".repeat(102 * 1024 - base.length - 500);
      const html = base.replace("</body>", `${padding}</body>`);

      // Only 2 trackable http(s) links: 2 * 250 = 500 -> exactly 102 KB (passes).
      await expect(
        checkEmail(doc, {
          html,
          trackingOverhead: { bytesPerTrackedLink: 250 },
        })
      ).resolves.toStrictEqual([]);

      // 2 * 251 = 502 -> over 102 KB (fails).
      const over = await checkEmail(doc, {
        html,
        trackingOverhead: { bytesPerTrackedLink: 251 },
      });
      expect(over.map((p) => p.code)).toStrictEqual(["html-too-large"]);
    });
  });

  describe("opt-in deliverability advisories", () => {
    it("emits zero advisories when omitted or false", async () => {
      const email = ready({
        props: { href: "http://bit.ly/deal", label: "Deal" },
        type: "button",
      });

      await expect(
        checkEmail(email, { html: "", subject: "FREE SALE!!!" })
      ).resolves.toStrictEqual([]);
      await expect(
        checkEmail(email, {
          deliverability: false,
          html: "",
          subject: "FREE SALE!!!",
        })
      ).resolves.toStrictEqual([]);
    });

    it("detects URL shorteners safely by hostname/subdomain and rejects userinfo/path spoofing", async () => {
      const email = ready(
        textBlock(
          "This message contains plenty of readable body copy so it is not flagged as image-heavy."
        ),
        {
          props: { href: "https://go.bit.ly/abc", label: "Shortened" },
          type: "button",
        },
        {
          props: { href: "https://go.custom.short/xyz", label: "Custom" },
          type: "button",
        },
        {
          props: { href: "https://rebrand.ly/offer", label: "Rebrand" },
          type: "button",
        },
        {
          props: {
            href: "https://bit.ly@acme.example/bit.ly/not-short",
            label: "Safe",
          },
          type: "button",
        },
        {
          props: { href: "https://notbit.ly/safe", label: "Suffix" },
          type: "button",
        }
      );

      const problems = await checkEmail(email, {
        deliverability: { urlShortenerHosts: ["custom.short"] },
        html: "",
      });
      const shortenerProblems = problems.filter(
        (p) => p.customCode === "deliverability-url-shortener"
      );

      expect(shortenerProblems).toHaveLength(3);
      expect(shortenerProblems.every((p) => p.severity === "advisory")).toBe(
        true
      );
      expect(shortenerProblems.map((p) => p.blockId)).toStrictEqual([
        "block-1",
        "block-2",
        "block-3",
      ]);
    });

    it("flags insecure http:// links while ignoring https, mailto, tel, merge tags, and localhost", async () => {
      const email = ready(
        textBlock(
          "This message has enough copy to stay clean apart from the insecure link check."
        ),
        {
          props: { href: "http://acme.example/promo", label: "Insecure" },
          type: "button",
        },
        {
          props: { href: "https://acme.example/ok", label: "Secure" },
          type: "button",
        },
        {
          props: { href: "mailto:hi@acme.example", label: "Email" },
          type: "button",
        },
        {
          props: { href: "tel:+15550100", label: "Call" },
          type: "button",
        },
        {
          props: { href: "{{cta_url}}", label: "Merge" },
          type: "button",
        },
        {
          props: { href: "http://127.0.0.1:3000/preview", label: "Local" },
          type: "button",
        },
        {
          props: { href: "http://localhost:8080/test", label: "Localhost" },
          type: "button",
        }
      );

      const problems = await checkEmail(email, {
        deliverability: true,
        html: "",
      });
      const insecure = problems.filter(
        (p) => p.customCode === "deliverability-insecure-link"
      );
      expect(insecure).toHaveLength(1);
      expect(insecure[0]).toMatchObject({
        blockId: "block-1",
        code: "custom-rule",
        severity: "advisory",
      });
    });

    it("flags view-in-browser and image-only Apple Intelligence openers", async () => {
      const viewInBrowser = ready(
        textBlock(
          "View this email in your browser. Here is the rest of the weekly newsletter with useful updates."
        )
      );
      const browserProblems = await checkEmail(viewInBrowser, {
        deliverability: true,
        html: "",
      });
      expect(deliverabilityCodes(browserProblems)).toStrictEqual([
        "deliverability-apple-intelligence-opener",
      ]);

      const imageOnly = ready({
        props: { alt: "Hero banner", src: "https://acme.example/hero.jpg" },
        type: "image",
      });
      const imageProblems = await checkEmail(imageOnly, {
        deliverability: true,
        html: "",
      });
      expect(deliverabilityCodes(imageProblems)).toStrictEqual([
        "deliverability-apple-intelligence-opener",
        "deliverability-image-heavy",
      ]);

      // Clean text opener should not trigger.
      const clean = ready(
        textBlock(
          "Quarterly product notes are ready. We shipped three improvements this month, including faster exports, clearer inbox previews, and better accessibility across desktop and phone clients."
        ),
        {
          props: { alt: "Hero banner", src: "https://acme.example/hero.jpg" },
          type: "image",
        }
      );
      const cleanProblems = await checkEmail(clean, {
        deliverability: true,
        html: "",
      });
      expect(deliverabilityCodes(cleanProblems)).toStrictEqual([]);
    });

    it("flags excessive link counts and image-heavy ratios with configurable thresholds", async () => {
      const buttons = Array.from({ length: 26 }, (_, index) => ({
        props: {
          href: `https://acme.example/${index}`,
          label: `Link ${index}`,
        },
        type: "button" as const,
      }));
      const manyLinks = ready(
        textBlock(
          "This email contains enough readable copy to avoid triggering the image-heavy advisory."
        ),
        ...buttons
      );
      const linkProblems = await checkEmail(manyLinks, {
        deliverability: true,
        html: "",
      });
      expect(deliverabilityCodes(linkProblems)).toStrictEqual([
        "deliverability-too-many-links",
      ]);

      const customLimit = await checkEmail(manyLinks, {
        deliverability: { maxLinks: 30 },
        html: "",
      });
      expect(deliverabilityCodes(customLimit)).toStrictEqual([]);

      // 4 images with 40 body words (< 15 words per image) triggers default image-heavy check.
      const imageHeavy = ready(
        textBlock("word ".repeat(40).trim()),
        {
          props: { alt: "One", src: "https://acme.example/1.jpg" },
          type: "image",
        },
        {
          props: { alt: "Two", src: "https://acme.example/2.jpg" },
          type: "image",
        },
        {
          props: { alt: "Three", src: "https://acme.example/3.jpg" },
          type: "image",
        },
        {
          props: { alt: "Four", src: "https://acme.example/4.jpg" },
          type: "image",
        }
      );
      const heavyProblems = await checkEmail(imageHeavy, {
        deliverability: true,
        html: "",
      });
      expect(deliverabilityCodes(heavyProblems)).toStrictEqual([
        "deliverability-image-heavy",
      ]);

      const relaxedRatio = await checkEmail(imageHeavy, {
        deliverability: { maxImageRatio: 0.2 },
        html: "",
      });
      expect(deliverabilityCodes(relaxedRatio)).toStrictEqual([]);

      // Zero words with an image is still image-heavy even when maxImageRatio >= 1.
      const zeroWords = ready({
        props: { alt: "Only image", src: "https://acme.example/only.jpg" },
        type: "image",
      });
      const zeroWordProblems = await checkEmail(zeroWords, {
        deliverability: { maxImageRatio: 1 },
        html: "",
      });
      expect(deliverabilityCodes(zeroWordProblems)).toContain(
        "deliverability-image-heavy"
      );
    });

    it("does not duplicate URL-shortener advisories when compatibility is active and enabled", async () => {
      const email = ready(
        textBlock(
          "This message contains plenty of readable body copy so it is not flagged as image-heavy."
        ),
        {
          props: { href: "https://bit.ly/deal", label: "Offer" },
          type: "button",
        }
      );

      const both = await checkEmail(email, {
        compatibility: true,
        deliverability: true,
        html: "",
      });
      const bothShorteners = both.filter(
        (p) =>
          p.compatibility?.feature === "url-shortener" ||
          p.customCode === "deliverability-url-shortener"
      );
      expect(bothShorteners).toHaveLength(1);
      expect(bothShorteners[0]?.code).toBe("client-compatibility");

      const compatOff = await checkEmail(email, {
        compatibility: false,
        deliverability: true,
        html: "",
      });
      expect(deliverabilityCodes(compatOff)).toStrictEqual([
        "deliverability-url-shortener",
      ]);

      const compatDisabled = await checkEmail(email, {
        compatibility: true,
        deliverability: true,
        disabledChecks: ["client-compatibility"],
        html: "",
      });
      const disabledShorteners = compatDisabled.filter(
        (p) =>
          p.compatibility?.feature === "url-shortener" ||
          p.customCode === "deliverability-url-shortener"
      );
      expect(disabledShorteners).toHaveLength(1);
      expect(disabledShorteners[0]?.customCode).toBe(
        "deliverability-url-shortener"
      );
    });

    it("keeps opt-in deliverability advisories when custom-rule is in disabledChecks", async () => {
      const email = ready(
        textBlock(
          "This message contains plenty of readable body copy so only the shortener link triggers."
        ),
        {
          props: { href: "https://bit.ly/keep", label: "Offer" },
          type: "button",
        }
      );
      const blockProblems = await checkEmail(email, {
        deliverability: true,
        disabledChecks: ["custom-rule"],
        html: "",
      });
      expect(deliverabilityCodes(blockProblems)).toStrictEqual([
        "deliverability-url-shortener",
      ]);

      const htmlDoc = createHtmlEmail({
        html: '<html lang="en"><body><p>Plenty of readable copy here for the newsletter subscribers today.</p><a href="https://bit.ly/keep">Offer</a></body></html>',
        settings: { language: "en", preheader: "Ready" },
      });
      const htmlProblems = await checkEmail(htmlDoc, {
        deliverability: true,
        disabledChecks: ["custom-rule"],
      });
      expect(deliverabilityCodes(htmlProblems)).toStrictEqual([
        "deliverability-url-shortener",
      ]);
    });

    it("ignores hidden display:none containers and tracking pixels in HTML opener and image-ratio checks", async () => {
      const bodyCopy =
        "Quarterly product notes are ready with enough readable words to keep this email balanced and easy to summarize.";
      const hiddenContainer = createHtmlEmail({
        html: `<div style="display:none"><img src="https://example.com/pixel.gif" /></div><p>${bodyCopy}</p>`,
        settings: { language: "en", preheader: "Quarterly notes" },
      });
      const containerProblems = await checkEmail(hiddenContainer, {
        deliverability: true,
      });
      expect(deliverabilityCodes(containerProblems)).toStrictEqual([]);

      const hiddenImg = createHtmlEmail({
        html: `<img style="DISPLAY: NONE !IMPORTANT" src="https://example.com/pixel.gif" /><p>${bodyCopy}</p>`,
        settings: { language: "en", preheader: "Quarterly notes" },
      });
      const imgProblems = await checkEmail(hiddenImg, {
        deliverability: true,
      });
      expect(deliverabilityCodes(imgProblems)).toStrictEqual([]);
    });

    it("scans repeated unclosed body tags in linear time on HtmlDocuments", async () => {
      const doc = createHtmlEmail({
        html: `${"<body>".repeat(15_000)}<img src="https://example.com/hero.jpg" alt="Hero">`,
        settings: { language: "en", preheader: "Ready" },
      });

      const started = performance.now();
      const problems = await checkEmail(doc, { deliverability: true });
      expect(performance.now() - started).toBeLessThan(200);
      expect(deliverabilityCodes(problems)).toStrictEqual([
        "deliverability-apple-intelligence-opener",
        "deliverability-image-heavy",
      ]);
    });

    it("evaluates subject-line ALL CAPS and excessive punctuation heuristics", async () => {
      const email = ready(
        textBlock(
          "Here is a balanced newsletter update with plenty of readable copy for every subscriber."
        )
      );

      const flagged = await checkEmail(email, {
        deliverability: { subject: "FLASH SALE TODAY!!!" },
        html: "",
      });
      expect(deliverabilityCodes(flagged)).toStrictEqual([
        "deliverability-subject-all-caps",
        "deliverability-subject-punctuation",
      ]);

      // Short acronyms, merge tags, caseless scripts, and normal punctuation stay clean.
      const cleanResults = await Promise.all(
        [
          "VIP",
          "Hi {{FIRST_NAME}}",
          "こんにちは世界",
          "Ready for spring?",
          "New release! Read more",
        ].map((subject) =>
          checkEmail(email, {
            deliverability: true,
            html: "",
            subject,
          })
        )
      );
      expect(cleanResults.map(deliverabilityCodes)).toStrictEqual([
        [],
        [],
        [],
        [],
        [],
      ]);
    });

    it("runs deliverability advisories on HtmlDocuments including preheader-stripped opener checks", async () => {
      const doc = createHtmlEmail({
        html: '<html lang="en"><body><div data-mq-preheader="true">Preview text</div><img src="https://acme.example/hero.jpg" alt="Hero"><a href="http://bit.ly/deal">Open offer</a></body></html>',
        settings: { language: "en", preheader: "Preview text" },
      });

      const problems = await checkEmail(doc, {
        deliverability: { subject: "ACT NOW?!" },
      });
      expect(deliverabilityCodes(problems)).toStrictEqual([
        "deliverability-url-shortener",
        "deliverability-insecure-link",
        "deliverability-apple-intelligence-opener",
        "deliverability-image-heavy",
        "deliverability-subject-all-caps",
        "deliverability-subject-punctuation",
      ]);
      expect(problems.every((p) => p.severity === "advisory")).toBe(true);
    });
  });
});
