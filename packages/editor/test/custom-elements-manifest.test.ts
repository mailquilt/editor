import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { buildEditorManifests } from "../custom-elements-manifest.ts";
import { HOST_APP_PROPERTIES } from "../src/host-app.js";

const themeSource = readFileSync(
  new URL("../src/theme.ts", import.meta.url),
  "utf-8"
);

describe(buildEditorManifests, () => {
  it("lists every HostAppProperties field on both MailquiltEditor and MailquiltShell", () => {
    const { customElementsManifest } = buildEditorManifests(themeSource);
    const declarations = customElementsManifest.modules[0]?.declarations ?? [];
    const expectedShared = [
      ...HOST_APP_PROPERTIES,
      "chrome",
      "locale",
      "preset",
      "theme",
      "value",
    ].toSorted();

    for (const name of ["MailquiltEditor", "MailquiltShell"]) {
      const decl = declarations.find((entry) => entry.name === name);
      expect(decl).toBeDefined();
      const fieldNames = (decl?.members ?? [])
        .filter((member) => member.kind === "field")
        .map((member) => member.name);

      for (const expected of expectedShared) {
        expect(fieldNames).toContain(expected);
      }
      expect(
        (decl?.attributes ?? []).some(
          (attr) =>
            attr.name === "hide-locale-switcher" &&
            attr.fieldName === "hideLocaleSwitcher"
        )
      ).toBe(true);
    }
  });

  it("documents preheader, focusFirst, focusLast, and --mq-min-height on both elements", () => {
    const { customElementsManifest } = buildEditorManifests(themeSource);
    const declarations = customElementsManifest.modules[0]?.declarations ?? [];
    for (const name of ["MailquiltEditor", "MailquiltShell"]) {
      const decl = declarations.find((entry) => entry.name === name);
      const methodNames = (decl?.members ?? [])
        .filter((member) => member.kind === "method")
        .map((member) => member.name);
      expect(
        (decl?.attributes ?? []).some(
          (attr) => attr.name === "preheader" && attr.fieldName === "preheader"
        )
      ).toBe(true);
      expect(methodNames).toContain("focusFirst");
      expect(methodNames).toContain("focusLast");
      expect(
        decl?.cssProperties.some((p) => p.name === "--mq-min-height")
      ).toBe(true);
    }
  });

  it("extracts every --mq-* token from theme.ts into CEM and CSS custom data", () => {
    const { cssCustomData, customElementsManifest } =
      buildEditorManifests(themeSource);
    const decl = customElementsManifest.modules[0]?.declarations[0];
    expect(decl?.cssProperties.length).toBeGreaterThan(20);
    expect(cssCustomData.properties.map((p) => p.name)).toStrictEqual(
      decl?.cssProperties.map((p) => p.name)
    );
  });
});
