import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  collectThirdPartyLicenses,
  formatThirdPartyLicenses,
  licenseOf,
} from "../licenses.ts";

const tempRoots: string[] = [];

const makePackageDir = (
  manifest: Record<string, unknown>,
  files: Record<string, string | null> = {}
) => {
  const root = mkdtempSync(path.join(tmpdir(), "mailquilt-license-test-"));
  tempRoots.push(root);
  writeFileSync(path.join(root, "package.json"), JSON.stringify(manifest));
  for (const [relativePath, content] of Object.entries(files)) {
    const target = path.join(root, relativePath);
    if (content === null) {
      mkdirSync(target, { recursive: true });
    } else {
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, content);
    }
  }
  return root;
};

const cleanupTempRoots = () => {
  while (tempRoots.length > 0) {
    const root = tempRoots.pop();
    if (root) {
      rmSync(root, { force: true, recursive: true });
    }
  }
};

describe(licenseOf, () => {
  afterEach(cleanupTempRoots);

  it("ignores a LICENSE directory and reads a regular license file", () => {
    const root = makePackageDir(
      { license: "MIT", name: "dir-pkg", version: "1.0.0" },
      {
        LICENSE: null,
        "LICENSE.txt": "Custom MIT text from file\n",
      }
    );

    expect(licenseOf(root)).toBe(
      "dir-pkg@1.0.0 (MIT)\n\nCustom MIT text from file"
    );
  });

  it("picks the first matching regular license file deterministically", () => {
    const root = makePackageDir(
      { license: "MIT", name: "multi-pkg", version: "1.2.3" },
      {
        "LICENSE.txt": "Second alphabetically",
        "LICENSE-APACHE": "First alphabetically",
      }
    );

    expect(licenseOf(root)).toBe(
      "multi-pkg@1.2.3 (MIT)\n\nFirst alphabetically"
    );
  });

  it("accepts a compound SPDX expression when a real license file exists", () => {
    const root = makePackageDir(
      { license: "MIT AND BSD-3-Clause", name: "dual-pkg", version: "2.0.0" },
      { LICENSE: "Full dual license notice" }
    );

    expect(licenseOf(root)).toBe(
      "dual-pkg@2.0.0 (MIT AND BSD-3-Clause)\n\nFull dual license notice"
    );
  });

  it.each(["MIT AND BSD-3-Clause", "MIT OR Apache-2.0", "MIT-0"])(
    "refuses %s without a license file instead of emitting MIT-only text",
    (license) => {
      const root = makePackageDir({
        author: "Jane Doe",
        license,
        name: "compound-pkg",
        version: "1.0.0",
      });

      expect(() => licenseOf(root)).toThrow(
        "compound-pkg has no license file."
      );
    }
  );

  it.each([
    ["MIT", "MIT License", "Jane Doe"],
    ["ISC", "ISC License", { name: "Jane Doe" }],
    [
      "MIT (http://mootools.net/license.txt)",
      "MIT License",
      "Valerio Proietti",
    ],
  ])(
    "generates standard text for %s with a valid author",
    (license, heading, author) => {
      const root = makePackageDir({
        author,
        license,
        name: "std-pkg",
        version: "1.0.0",
      });

      const notice = licenseOf(root);
      expect(notice).toContain(`std-pkg@1.0.0 (${license})`);
      expect(notice).toContain(heading);
    }
  );

  it("supports legacy licenses array entries", () => {
    const root = makePackageDir({
      author: "Legacy Author",
      licenses: [{ type: "ISC" }],
      name: "legacy-pkg",
      version: "0.1.0",
    });

    expect(licenseOf(root)).toContain("legacy-pkg@0.1.0 (ISC)");
  });

  it("preserves all legacy licenses array entries and refuses multi-license packages without a license file", () => {
    const withFile = makePackageDir(
      {
        licenses: [{ type: "MIT" }, { type: "BSD-3-Clause" }],
        name: "legacy-dual",
        version: "1.0.0",
      },
      { LICENSE: "Dual license text" }
    );
    expect(licenseOf(withFile)).toBe(
      "legacy-dual@1.0.0 (MIT OR BSD-3-Clause)\n\nDual license text"
    );

    const withoutFile = makePackageDir({
      author: "Legacy Author",
      licenses: [{ type: "MIT" }, { type: "BSD-3-Clause" }],
      name: "legacy-dual-no-file",
      version: "1.0.0",
    });
    expect(() => licenseOf(withoutFile)).toThrow(
      "legacy-dual-no-file has no license file."
    );
  });

  it("normalizes CRLF line endings in license files to LF", () => {
    const root = makePackageDir(
      { license: "0BSD", name: "crlf-pkg", version: "1.0.0" },
      { LICENSE: "Line one\r\nLine two\r\n" }
    );

    expect(licenseOf(root)).toBe("crlf-pkg@1.0.0 (0BSD)\n\nLine one\nLine two");
  });

  it("uses a real license file even when author is an object without a name", () => {
    const root = makePackageDir(
      {
        author: { url: "https://example.com" },
        license: "MIT",
        name: "url-author-pkg",
        version: "1.0.0",
      },
      { LICENSE: "File license wins" }
    );

    expect(licenseOf(root)).toBe(
      "url-author-pkg@1.0.0 (MIT)\n\nFile license wins"
    );
  });

  it.each([
    [{ license: "MIT", name: "", version: "1.0.0" }, "name"],
    [{ license: "MIT", name: "bad-ver", version: 123 }, "version"],
    [
      {
        license: { url: "https://example.com" },
        name: "bad-lic",
        version: "1.0.0",
      },
      "license",
    ],
    [
      {
        author: { url: "https://example.com" },
        license: "MIT",
        name: "nameless-author",
        version: "1.0.0",
      },
      "copyright holder",
    ],
  ])("rejects invalid manifest fields (%s)", (manifest, expectedMessage) => {
    const root = makePackageDir(manifest);

    expect(() => licenseOf(root)).toThrow(expectedMessage);
  });
});

describe(collectThirdPartyLicenses, () => {
  afterEach(cleanupTempRoots);

  it("skips virtual module IDs, deduplicates identical notices across paths, and sorts deterministically", () => {
    const base = mkdtempSync(path.join(tmpdir(), "mailquilt-bundle-test-"));
    tempRoots.push(base);
    const writePkg = (
      relDir: string,
      manifest: Record<string, unknown>,
      licenseText: string
    ) => {
      const dir = path.join(base, relDir);
      mkdirSync(dir, { recursive: true });
      writeFileSync(path.join(dir, "package.json"), JSON.stringify(manifest));
      writeFileSync(path.join(dir, "LICENSE"), licenseText);
      return dir;
    };

    const pkgZ = writePkg(
      "a/node_modules/zeta-pkg",
      { license: "MIT", name: "zeta-pkg", version: "1.0.0" },
      "Zeta MIT"
    );
    const pkgA1 = writePkg(
      "a/node_modules/alpha-pkg",
      { license: "ISC", name: "alpha-pkg", version: "2.0.0" },
      "Alpha ISC"
    );
    const pkgA2 = writePkg(
      "b/node_modules/alpha-pkg",
      { license: "ISC", name: "alpha-pkg", version: "2.0.0" },
      "Alpha ISC"
    );

    const notices = collectThirdPartyLicenses([
      `\0${path.join(base, "virtual/node_modules/ghost-pkg/index.js")}`,
      path.join(pkgZ, "index.js"),
      path.join(pkgA2, "dist/index.js"),
      path.join(pkgA1, "index.js"),
    ]);

    expect(notices).toStrictEqual([
      "alpha-pkg@2.0.0 (ISC)\n\nAlpha ISC",
      "zeta-pkg@1.0.0 (MIT)\n\nZeta MIT",
    ]);
  });
});

describe(formatThirdPartyLicenses, () => {
  it("deduplicates repeated license bodies into a numbered appendix while keeping every package heading, copyright line, and unique license inline", () => {
    const sharedBody =
      "Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software.";
    const uniqueBody =
      "Custom one-off permissive license text that is long enough to exceed two hundred characters so it stays inline instead of being hoisted into the shared appendix at the bottom of the third-party notices file.";

    const output = formatThirdPartyLicenses([
      `pkg-a@1.0.0 (MIT)\n\nCopyright (c) Alice\n\n${sharedBody}`,
      `pkg-b@2.0.0 (MIT)\n\nCopyright (c) Bob\n\n${sharedBody}`,
      `pkg-c@3.0.0 (Custom)\n\nCopyright (c) Carol\n\n${uniqueBody}`,
    ]);

    expect({
      hasAppendix: output.includes(`License Appendix [1]\n\n${sharedBody}`),
      hasPkgA: output.includes("pkg-a@1.0.0 (MIT)\n\nCopyright (c) Alice"),
      hasPkgB: output.includes("pkg-b@2.0.0 (MIT)\n\nCopyright (c) Bob"),
      hasPointer: output.includes(
        "See full license text in License Appendix [1] below."
      ),
      hasUniqueInline: output.includes(
        `pkg-c@3.0.0 (Custom)\n\nCopyright (c) Carol\n\n${uniqueBody}`
      ),
      sharedOccurrences: output.split(sharedBody).length - 1,
    }).toStrictEqual({
      hasAppendix: true,
      hasPkgA: true,
      hasPkgB: true,
      hasPointer: true,
      hasUniqueInline: true,
      sharedOccurrences: 1,
    });
  });

  it("preserves hyphenated package headers and does not split a license containing a 72-hyphen divider", () => {
    const sharedBody =
      "Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software.";
    const divider = "-".repeat(72);

    const output = formatThirdPartyLicenses([
      `wrapper-pkg@1.0.0 (MIT)\n\nBundled in wrapper-pkg:\nlit-html@3.3.3 (MIT)\nCopyright (c) Google\n\n${sharedBody}`,
      `other-pkg@2.0.0 (MIT)\n\nCopyright (c) Bob\n\n${sharedBody}`,
      `divided-pkg@1.0.0 (Custom)\n\nSection 1\n${divider}\nSection 2`,
    ]);

    expect({
      hasHyphenatedHeader: output.includes("lit-html@3.3.3 (MIT)"),
      hasIntactDividerNotice: output.includes(
        `divided-pkg@1.0.0 (Custom)\n\nSection 1\n${divider}\nSection 2`
      ),
      sharedOccurrences: output.split(sharedBody).length - 1,
    }).toStrictEqual({
      hasHyphenatedHeader: true,
      hasIntactDividerNotice: true,
      sharedOccurrences: 1,
    });
  });
});
