import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = createRequire(process.argv[2])("@playwright/test");
const [, , , file, out, only] = process.argv;
const b = await chromium.launch();

try {
  const p = await b.newPage({
    viewport: { width: 2620, height: 1500 },
    deviceScaleFactor: +(process.env.SCALE || 2),
  });
  p.on("console", (m) => console.log("console:", m.text()));
  p.on("pageerror", (e) => console.log("error:", e.message));
  await p.goto(pathToFileURL(file).href);
  await p.waitForSelector("body[data-ready]", { state: "attached", timeout: 20000 });
  for (const id of await p.$$eval("section.frame", (s) => s.map((e) => e.id))) {
    if (only && !only.split(",").some((o) => id.startsWith(o))) continue;
    await p.locator(`[id="${id}"]`).screenshot({ path: path.join(out, `${id}.png`) });
  }
} finally {
  await b.close();
}
