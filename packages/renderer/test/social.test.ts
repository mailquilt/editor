import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import nodePath from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  contrastRatio,
  relativeLuminance,
  SOCIAL_NETWORKS,
} from "@mailquilt/core/internal";
import sharp from "sharp";
import { describe, expect, it, onTestFinished } from "vitest";

import packageJson from "../package.json" with { type: "json" };
import { renderEmail } from "../src/index.js";
import { socialIconUrl } from "../src/internal.js";
import { emailWith, isDistFresh, readable } from "./email-with.js";

const social = (props: Record<string, unknown>) => ({
  props,
  type: "social" as const,
});

describe("a Social Block", () => {
  it("matches the saved HTML for each icon style and size, with the Host app's icons", async () => {
    await expect(
      renderEmail(
        emailWith(
          social({
            links: [
              { network: "facebook", url: "https://facebook.com/shop" },
              { network: "instagram" },
              { network: "website", url: "{{site_url}}" },
            ],
          }),
          social({
            align: "center",
            iconSize: 40,
            iconStyle: "white",
            links: [
              { network: "youtube", url: "https://youtube.com/@shop" },
              { network: "x", url: "https://x.com/shop" },
            ],
          }),
          social({
            align: "right",
            iconSize: 48,
            links: [
              { network: "bluesky", url: "https://bsky.app/profile/shop" },
            ],
          })
        ),
        // Without the slash a base URL usually ends with.
        { socialIconsUrl: "https://cdn.shop.example/mail-icons" }
      ).then(readable)
    ).resolves.toMatchFileSnapshot("expected/social.html");
  });

  // An empty one, as an unset environment variable gives, would be a path.
  it("loads its icons from jsDelivr, at the renderer's own version, when socialIconsUrl is unset or empty", async () => {
    const email = emailWith(
      social({ links: [{ network: "x", url: "https://x.com/shop" }] })
    );
    const expected = `src="https://cdn.jsdelivr.net/npm/@mailquilt/renderer@${packageJson.version}/icons/x-color.png"`;

    await expect(renderEmail(email)).resolves.toContain(expected);
    await expect(renderEmail(email, { socialIconsUrl: "" })).resolves.toContain(
      expected
    );
  });

  it("escapes its link URLs and the Host app's base URL", async () => {
    const html = await renderEmail(
      emailWith(
        social({
          links: [
            { network: "website", url: 'https://shop.example/?a=1&b="2"' },
          ],
        })
      ),
      { socialIconsUrl: 'https://cdn.shop.example/?"&/' }
    );

    expect(html).toContain(
      'href="https://shop.example/?a=1&amp;b=&quot;2&quot;"'
    );
    expect(html).toContain(
      'src="https://cdn.shop.example/?&quot;&amp;/website-color.png"'
    );
  });
});

/** The relative luminance of white, and of #1F1F1F, which Outlook's dark mode gives a white Row. */
const WHITE = 1;
const DARK = 0.0137;

/** Whether a twentieth of an icon's RGBA pixels, or more, stands out from `background` by 3:1. */
const showsOn = (pixels: Buffer | undefined, background: number) => {
  if (pixels === undefined) {
    return false;
  }
  let standingOut = 0;
  for (let index = 0; index < pixels.length; index += 4) {
    const [red = 0, green = 0, blue = 0, alpha = 0] = pixels.subarray(
      index,
      index + 4
    );
    if (
      alpha > 230 &&
      contrastRatio(
        relativeLuminance(red / 255, green / 255, blue / 255),
        background
      ) >= 3
    ) {
      standingOut += 1;
    }
  }
  return standingOut >= pixels.length / 4 / 20;
};

const pkgRoot = fileURLToPath(new URL("..", import.meta.url));

describe("the Social icons", () => {
  // jsDelivr serves the icons and their notice from the published package, so
  // anything left out would be a broken image or missing licence notice.
  it("are each in the package's files, in both styles, with their notice", () => {
    expect(packageJson.files).toContain("icons");

    const required = [
      ...(
        Object.keys(SOCIAL_NETWORKS) as (keyof typeof SOCIAL_NETWORKS)[]
      ).flatMap((network) =>
        (["color", "white"] as const).map((style) =>
          socialIconUrl(network, style, "icons")
        )
      ),
      "icons/NOTICE.md",
    ];
    const missing = required.filter(
      (file) => !existsSync(nodePath.join(pkgRoot, file))
    );

    expect(missing).toStrictEqual([]);
  });

  // Dark mode in Outlook, Yahoo and the Gmail app on iPhone turns a white
  // background near-black and leaves the images as they are.
  it("in color, each has a part that shows on white and a part that shows on a dark background", async () => {
    const networks = Object.keys(
      SOCIAL_NETWORKS
    ) as (keyof typeof SOCIAL_NETWORKS)[];
    const icons = await Promise.all(
      networks.map((network) =>
        sharp(
          fileURLToPath(
            new URL(
              `../${socialIconUrl(network, "color", "icons")}`,
              import.meta.url
            )
          )
        )
          .ensureAlpha()
          .raw()
          .toBuffer()
      )
    );

    const hidden = networks.filter(
      (_, index) =>
        !(showsOn(icons[index], WHITE) && showsOn(icons[index], DARK))
    );

    expect(hidden).toStrictEqual([]);
  });
});

describe("@mailquilt/renderer/internal", () => {
  it(
    "ships internal/package.json for legacy resolvers that ignore exports",
    { timeout: 20_000 },
    async () => {
      const internalDir = nodePath.join(pkgRoot, "internal");
      const manifestPath = nodePath.join(internalDir, "package.json");
      const manifest = JSON.parse(readFileSync(manifestPath, "utf-8")) as {
        main: string;
        types: string;
      };

      expect(manifest).toStrictEqual({
        main: "../dist/internal.js",
        types: "../dist/internal.d.ts",
      });
      expect(packageJson.files).toContain("internal");
      expect(packageJson.files).toContain("dist");

      let resolvedMain = nodePath.resolve(internalDir, manifest.main);
      let resolvedTypes = nodePath.resolve(internalDir, manifest.types);
      if (!isDistFresh(pkgRoot, resolvedMain, resolvedTypes)) {
        // Fallback when tests run before a package build or after local src/ edits.
        const tempPkg = mkdtempSync(
          nodePath.join(tmpdir(), "mq-renderer-internal-")
        );
        onTestFinished(() => {
          rmSync(tempPkg, { force: true, recursive: true });
        });
        const { build } = await import("tsdown");
        await build({
          cwd: pkgRoot,
          dts: true,
          logLevel: "silent",
          outDir: nodePath.join(tempPkg, "dist"),
        });
        const tempInternalDir = nodePath.join(tempPkg, "internal");
        mkdirSync(tempInternalDir, { recursive: true });
        writeFileSync(
          nodePath.join(tempInternalDir, "package.json"),
          JSON.stringify(manifest)
        );
        resolvedMain = nodePath.resolve(tempInternalDir, manifest.main);
        resolvedTypes = nodePath.resolve(tempInternalDir, manifest.types);
      }

      expect(existsSync(resolvedTypes)).toBe(true);

      const imported = (await import(pathToFileURL(resolvedMain).href)) as {
        socialIconUrl?: typeof socialIconUrl;
      };
      expect(imported.socialIconUrl?.("x", "color")).toBe(
        socialIconUrl("x", "color")
      );
    }
  );
});
