import { createEmail } from "@mailquilt/core";
import { GMAIL_CLIP_BYTES } from "@mailquilt/renderer/internal";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  checkZoom,
  createCheck,
  kilobytes,
  withSamples,
} from "../src/check-mode.js";

const WIDTH = 600;

describe(checkZoom, () => {
  it("draws nothing smaller where there's no room to measure or room to spare", () => {
    expect(checkZoom(0, WIDTH)).toBe(1);
    expect(checkZoom(2000, WIDTH)).toBe(1);
  });

  it("scales both side by side, down to 80% of their size", () => {
    expect(checkZoom(788, WIDTH)).toBeCloseTo(0.8, 5);
  });

  it("puts the phone below under 80%, and scales the inbox to the room", () => {
    expect(checkZoom(787, WIDTH)).toBe(1);
    expect(checkZoom(500, WIDTH)).toBeCloseTo(500 / 640, 5);
  });
});

describe(kilobytes, () => {
  it("shows an email over Gmail's cut-off as more than 102 KB, and one under as less", () => {
    expect(kilobytes(GMAIL_CLIP_BYTES + 1)).toBeGreaterThan(102);
    expect(kilobytes(GMAIL_CLIP_BYTES)).toBe(102);
    expect(kilobytes(GMAIL_CLIP_BYTES - 400)).toBeLessThan(102);
  });
});

describe(withSamples, () => {
  const tags = [
    { name: "first_name", sample: "Ana" },
    { name: "special", sample: `A "quote" & 'single' <tag>` },
  ];

  it("fills a tag in the export, and leaves one its markup cuts in two as written", () => {
    expect(withSamples("Hi {{first_name}}", tags, true)).toBe("Hi Ana");
    expect(withSamples("<strong>Hi {{first</strong>_name}}", tags, true)).toBe(
      "<strong>Hi {{first</strong>_name}}"
    );
  });

  it("HTML-escapes attribute samples while leaving plain text samples raw", () => {
    expect(
      withSamples(
        '<a href="https://example.com/{{special}}" title="{{special}}">x</a>',
        tags,
        true
      )
    ).toBe(
      '<a href="https://example.com/A &quot;quote&quot; &amp; &#39;single&#39; &lt;tag&gt;" title="A &quot;quote&quot; &amp; &#39;single&#39; &lt;tag&gt;">x</a>'
    );
    expect(withSamples("Hello {{special}}", tags, false)).toBe(
      `Hello A "quote" & 'single' <tag>`
    );
  });
});

class MockDOMParser {
  readonly #tag = /<[^>]+>/gu;

  parseFromString(html: string) {
    return {
      body: {
        querySelectorAll: () => [],
        textContent: html.replaceAll(this.#tag, " "),
      },
    };
  }
}

describe(createCheck, () => {
  beforeEach(() => {
    vi.stubGlobal("DOMParser", MockDOMParser);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("announces a cached success when returning to Check after leaving mid-run", async () => {
    let resolveExport!: (value: string) => void;
    // oxlint-disable-next-line promise/avoid-new -- Deferred export resolved by the test.
    const promise = new Promise<string>((resolve) => {
      resolveExport = resolve;
    });
    let shown = true;
    const said: string[] = [];
    const check = createCheck({
      email: () => createEmail(),
      exportHtml: () => promise,
      exportText: () => "Hi",
      isShown: () => shown,
      mergeTags: () => {},
      requestUpdate: () => {},
      say: (words) => {
        said.push(words);
      },
      sendTest: () => {},
      subject: () => {},
      text: (id) => id,
    });

    check.ensure();
    shown = false;
    check.leave();
    resolveExport("<html><body><p>Hello</p></body></html>");
    await vi.waitFor(() => {
      expect(check.run?.result).toBeDefined();
    });
    expect(said).toStrictEqual([]);

    // Re-entering Check announces once for that visit, not on repeat renders.
    shown = true;
    check.ensure();
    check.ensure();
    expect(said).toHaveLength(1);

    // Leaving and re-entering again announces once per visit.
    shown = false;
    check.leave();
    shown = true;
    check.ensure();
    expect(said).toHaveLength(2);
  });

  it("announces an unheard late failure and retries when returning to Check", async () => {
    let attempt = 0;
    let rejectFirstExport!: (reason?: unknown) => void;
    // oxlint-disable-next-line promise/avoid-new -- Deferred export rejected by the test.
    const firstPromise = new Promise<string>((_resolve, reject) => {
      rejectFirstExport = reject;
    });
    let shown = true;
    const said: string[] = [];
    const check = createCheck({
      email: () => createEmail(),
      exportHtml: () => {
        attempt += 1;
        return attempt === 1
          ? firstPromise
          : Promise.resolve("<html><body><p>Recovered</p></body></html>");
      },
      exportText: () => "Hi",
      isShown: () => shown,
      mergeTags: () => {},
      requestUpdate: () => {},
      say: (words) => {
        said.push(words);
      },
      sendTest: () => {},
      subject: () => {},
      text: (id) => id,
    });

    check.ensure();
    shown = false;
    check.leave();
    rejectFirstExport(new Error("boom"));
    await vi.waitFor(() => {
      expect(check.run?.result).toStrictEqual({ failure: "boom" });
    });
    expect(said).toStrictEqual([]);

    shown = true;
    check.ensure();
    await vi.waitFor(() => {
      expect(attempt).toBe(2);
      expect(check.run?.result && "html" in check.run.result).toBeTruthy();
    });
    expect(said[0]).toBe("check.cantCheck");
    expect(said).toHaveLength(2);
  });

  it("treats null mergeTags from a JS host as no merge tags", async () => {
    const check = createCheck({
      email: () => createEmail(),
      exportHtml: () =>
        Promise.resolve("<html><body><p>Hello</p></body></html>"),
      exportText: () => "Hi",
      isShown: () => true,
      mergeTags: () => null as unknown as undefined,
      requestUpdate: () => {},
      say: () => {},
      sendTest: () => {},
      subject: () => {},
      text: (id) => id,
    });

    check.ensure();
    await vi.waitFor(() => {
      expect(check.run?.result).toBeDefined();
    });
    expect(
      check.run?.result && "ran" in check.run.result
        ? check.run.result.ran.mergeTags
        : undefined
    ).toBeFalsy();
  });
});
