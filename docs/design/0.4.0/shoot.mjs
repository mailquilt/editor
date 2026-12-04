import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = createRequire(process.argv[2])("@playwright/test");
const [, , , file, out, only] = process.argv;
const prefixes = only
  ? only
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean)
  : [];
const b = await chromium.launch();

try {
  const p = await b.newPage({
    viewport: { width: 2620, height: 1500 },
    deviceScaleFactor: +(process.env.SCALE || 2),
  });
  const pageErrors = [];
  const assertNoPageErrors = () => {
    if (pageErrors.length > 0) {
      throw new Error(
        `Page error(s) in ${file}:\n${pageErrors.map((e) => e.message).join("\n")}`
      );
    }
  };
  p.on("console", (m) => console.log("console:", m.text()));
  p.on("pageerror", (e) => {
    pageErrors.push(e);
    console.error("error:", e.message);
  });
  await p.goto(pathToFileURL(file).href);
  await p.waitForSelector("body[data-ready]", { state: "attached", timeout: 20000 });
  assertNoPageErrors();
  for (const id of await p.$$eval("section.frame", (s) => s.map((e) => e.id))) {
    if (prefixes.length > 0 && !prefixes.some((o) => id.startsWith(o))) continue;
    await p.locator(`[id="${id}"]`).screenshot({ path: path.join(out, `${id}.png`) });
  }
  assertNoPageErrors();
} finally {
  await b.close();
}
