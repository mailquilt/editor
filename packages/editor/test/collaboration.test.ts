import type { CollaboratorPresence } from "@mailquilt/core";
import { Plugin } from "prosemirror-state";
import { describe, expect, it, vi } from "vitest";

import { BLOCK_VIEWS } from "../src/block-types.js";
import {
  contrastTextOnColor,
  formatCommentTime,
  initialsOf,
  isSameLocalPresence,
  resolveCollaborators,
  resolveRichTextPlugins,
  safeAvatarUrl,
  safeCollaboratorColor,
} from "../src/collaboration.js";

describe("collaboration helpers", () => {
  it("picks WCAG-contrasted foreground ink for light and dark collaborator colors", () => {
    const samples = [
      ["#2563eb", "#ffffff"],
      ["#111827", "#ffffff"],
      ["#facc15", "#14161a"],
      ["#f3f4f6", "#14161a"],
      ["#fff", "#14161a"],
      ["#000", "#ffffff"],
      ["rgb(250, 204, 21)", "#14161a"],
      ["rgb(29, 78, 216)", "#ffffff"],
    ] as const;

    expect(samples.map(([color]) => contrastTextOnColor(color))).toStrictEqual(
      samples.map(([, expected]) => expected)
    );
  });

  it("validates collaborator colors against unsafe CSS inputs", () => {
    expect(safeCollaboratorColor("#0f766e")).toBe("#0f766e");
    expect(safeCollaboratorColor("rgb(15, 118, 110)")).toBe(
      "rgb(15, 118, 110)"
    );
    expect(safeCollaboratorColor("red; background:url(x)")).toBe("#2563eb");
    expect(safeCollaboratorColor(undefined)).toBe("#2563eb");
  });

  it("validates avatar URLs against unsafe schemes", () => {
    const scriptScheme = ["java", "script:alert(1)"].join("");
    expect(safeAvatarUrl("https://example.com/a.png")).toBe(
      "https://example.com/a.png"
    );
    expect(safeAvatarUrl("data:image/png;base64,AAAA")).toBe(
      "data:image/png;base64,AAAA"
    );
    expect(safeAvatarUrl(scriptScheme)).toBeUndefined();
    expect(safeAvatarUrl("not a url")).toBeUndefined();
  });

  it("extracts crisp 1-2 character initials", () => {
    expect(initialsOf("Maya Lin")).toBe("ML");
    expect(initialsOf("Alex")).toBe("AL");
    expect(initialsOf("A")).toBe("A");
    expect(initialsOf("   ")).toBe("?");
  });

  it("merges declarative presence with imperative overrides and excludes currentUser", () => {
    const maya: CollaboratorPresence = {
      color: "#2563eb",
      name: "Maya",
      userId: "u-maya",
    };
    const dev: CollaboratorPresence = {
      color: "#059669",
      name: "Dev",
      userId: "u-dev",
    };
    const me: CollaboratorPresence = {
      color: "#7c3aed",
      name: "Me",
      userId: "u-me",
    };
    const overrides = new Map<string, CollaboratorPresence | null>([
      ["u-dev", null],
      [
        "u-sara",
        {
          color: "#d97706",
          name: "Sara",
          userId: "u-sara",
        },
      ],
    ]);

    const resolved = resolveCollaborators([maya, dev, me], overrides, "u-me");
    expect(resolved.map((p) => p.userId)).toStrictEqual(["u-maya", "u-sara"]);
  });

  it("formats recent and older comment timestamps cleanly", () => {
    const now = new Date().toISOString();
    expect(formatCommentTime(now, "en", "Just now")).toBe("Just now");

    const fiveMinsAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    expect(formatCommentTime(fiveMinsAgo, "en", "Just now")).toMatch(/5/u);
    expect(formatCommentTime("not-a-date", "en", "Just now")).toBe(
      "not-a-date"
    );
  });

  it("normalizes richTextPlugins arrays and full bindings", () => {
    const plugin = new Plugin({});
    const destroy = vi.fn<() => void>();
    const ctx = {
      blockId: "b1",
      blockType: "text" as const,
      schema: BLOCK_VIEWS.text.text.schema,
    };

    expect(resolveRichTextPlugins(undefined, ctx)).toBeUndefined();
    expect(resolveRichTextPlugins(() => [], ctx)).toBeUndefined();
    expect(resolveRichTextPlugins(() => [plugin], ctx)).toStrictEqual({
      plugins: [plugin],
    });
    expect(
      resolveRichTextPlugins(
        () => ({ destroy, managesRemoteSync: true, plugins: [plugin] }),
        ctx
      )
    ).toStrictEqual({
      destroy,
      managesRemoteSync: true,
      plugins: [plugin],
    });
  });

  it("deduplicates identical local presence snapshots", () => {
    const a = {
      editing: false,
      mode: "edit" as const,
      target: { blockId: "b1", type: "block" as const },
    };
    expect(isSameLocalPresence(a, { ...a })).toBe(true);
    expect(isSameLocalPresence(a, { ...a, editing: true })).toBe(false);
    expect(
      isSameLocalPresence(a, {
        ...a,
        target: { blockId: "b2", type: "block" },
      })
    ).toBe(false);
  });
});
