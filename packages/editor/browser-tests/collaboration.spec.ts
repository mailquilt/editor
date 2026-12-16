import { createHtmlEmail } from "@mailquilt/core";
import type {
  BlocksDocument,
  ChangeMeta,
  CollaboratorPresence,
  CommentThread,
  Operation,
  RichTextDocument,
} from "@mailquilt/core";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import type {
  LocalPresenceState,
  MailquiltEditor,
  MailquiltShell,
} from "../src/index.js";
import {
  canvas,
  currentValue,
  emailWith,
  openTestPage,
  setEmail,
  settle,
  setValue,
  test,
  textBlock,
  undoByKey,
  violations,
} from "./helpers.js";

const DESKTOP = { height: 900, width: 1440 };
const PHONE = { height: 844, width: 390 };
const NARROW_PHONE = { height: 700, width: 320 };

const docWith = (text: string): RichTextDocument => ({
  content: [{ content: [{ text, type: "text" }], type: "paragraph" }],
  type: "doc",
});

const checkAxe = async (page: Page, selector = "mailquilt-editor") => {
  await settle(page);
  expect(await violations(page, selector)).toStrictEqual([]);
};

const setTheme = async (page: Page, theme: "dark" | "light") => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await canvas(page).evaluate((el, next) => {
    (el as MailquiltEditor).theme = next;
  }, theme);
  await settle(page);
};

test.describe("Multiplayer presence, comments & collaboration (0.11.0)", () => {
  test("renders zero presence or comment chrome when unset", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await openTestPage(page);
    await settle(page);

    await expect(canvas(page).getByTestId("presence-stack")).toHaveCount(0);
    await expect(canvas(page).getByTestId("comments-toggle")).toHaveCount(0);
    await expect(canvas(page).getByTestId("comment-pin")).toHaveCount(0);
    await expect(canvas(page).getByTestId("peer-pill")).toHaveCount(0);
    await expect(canvas(page).getByTestId("comments-panel")).toHaveCount(0);
  });

  test("syncs two live <mailquilt-editor> editors via subscribeOperations(ops, meta) + applyRemote() with undo isolation and focus preservation", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await openTestPage(page);
    await setEmail(page, [[["First paragraph", "Second paragraph"]]]);

    const initial = (await currentValue(page)) as BlocksDocument;
    const block1Id = initial.rows[0]?.columns[0]?.blocks[0]?.id ?? "";
    const block2Id = initial.rows[0]?.columns[0]?.blocks[1]?.id ?? "";

    // Mount a second <mailquilt-editor> peer on the page and bridge them with ChangeMeta.
    await page.evaluate((doc) => {
      const a = document.querySelector("mailquilt-editor") as MailquiltEditor;
      const b = document.createElement("mailquilt-editor") as MailquiltEditor;
      b.id = "peer-b";
      b.value = structuredClone(doc);
      document.body.append(b);

      const originsA: string[] = [];
      const originsB: string[] = [];
      (window as unknown as Record<string, unknown>).__collabLog = {
        originsA,
        originsB,
      };

      a.subscribeOperations((ops: readonly Operation[], meta: ChangeMeta) => {
        originsA.push(meta.origin);
        if (meta.origin !== "remote") {
          b.applyRemote(ops);
        }
      });
      b.subscribeOperations((ops: readonly Operation[], meta: ChangeMeta) => {
        originsB.push(meta.origin);
        if (meta.origin !== "remote") {
          a.applyRemote(ops);
        }
      });
    }, initial);

    await settle(page);

    // Focus Block 1 in editor A before a remote edit arrives on Block 2 from editor B.
    await textBlock(page).nth(0).click();
    await expect(textBlock(page).nth(0)).toBeFocused();

    // Editor B edits Block 2 -> syncs remotely to Editor A without stealing focus from Block 1.
    await page.evaluate(
      ({ b2Id, content }) => {
        const b = document.querySelector("#peer-b") as MailquiltEditor;
        b.apply({
          blockId: b2Id,
          props: { content },
          type: "updateBlockProps",
        });
      },
      { b2Id: block2Id, content: docWith("Remote update on block 2") }
    );

    await expect(textBlock(page).nth(1)).toHaveText("Remote update on block 2");
    await expect(textBlock(page).nth(0)).toBeFocused();

    // Editor A edits Block 1 locally, then presses Undo: only A's edit reverts, B's remote edit stays!
    await page.evaluate(
      ({ b1Id, content }) => {
        const a = document.querySelector("mailquilt-editor") as MailquiltEditor;
        a.apply({
          blockId: b1Id,
          props: { content },
          type: "updateBlockProps",
        });
      },
      { b1Id: block1Id, content: docWith("Local edit on block 1") }
    );
    await expect(textBlock(page).nth(0)).toHaveText("Local edit on block 1");

    await textBlock(page).nth(0).click();
    await undoByKey(page);

    await expect(textBlock(page).nth(0)).toHaveText("First paragraph");
    await expect(textBlock(page).nth(1)).toHaveText("Remote update on block 2");

    // Verify no echo loops occurred in ChangeMeta origins.
    const log = await page.evaluate(
      () =>
        (window as unknown as Record<string, unknown>).__collabLog as {
          originsA: string[];
          originsB: string[];
        }
    );
    expect(log.originsA).toStrictEqual(["remote", "local", "undo"]);
    expect(log.originsB).toStrictEqual(["local", "remote", "remote"]);

    // Remove peer B before checking Full HTML Mode on the main editor.
    await page.evaluate(() => {
      document.querySelector("#peer-b")?.remove();
    });

    // Verify applyRemote() also works in Full HTML Mode.
    const htmlDoc = createHtmlEmail({ html: "<p>Initial HTML</p>" });
    await setValue(page, htmlDoc);
    const htmlRemoteResult = await canvas(page).evaluate((el) =>
      (el as MailquiltEditor).applyRemote([
        {
          html: "<p>Synced remote HTML</p>",
          previousHtml: "<p>Initial HTML</p>",
          type: "setHtml",
        },
      ])
    );
    expect(htmlRemoteResult).toStrictEqual({ appliedCount: 1, ok: true });
    const updatedHtml = await canvas(page).evaluate(
      (el) => (el as MailquiltEditor).value
    );
    expect(updatedHtml?.kind === "html" ? updatedHtml.html : "").toBe(
      "<p>Synced remote HTML</p>"
    );
  });

  test("renders live presence stack, Collaborators popover click-to-jump, WCAG-contrasted canvas pills, setPresence(), and mq-presence events", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await openTestPage(page);
    await setEmail(page, [[["Hero headline"]], [["Body paragraph"]]]);

    const doc = (await currentValue(page)) as BlocksDocument;
    const row1Id = doc.rows[0]?.id ?? "";
    const row2Id = doc.rows[1]?.id ?? "";
    const block1Id = doc.rows[0]?.columns[0]?.blocks[0]?.id ?? "";
    const block2Id = doc.rows[1]?.columns[0]?.blocks[0]?.id ?? "";

    // Record mq-presence events emitted by local navigation.
    await canvas(page).evaluate((el) => {
      const events: LocalPresenceState[] = [];
      (window as unknown as Record<string, unknown>).__presenceEvents = events;
      el.addEventListener("mq-presence", (ev) => {
        events.push((ev as CustomEvent<LocalPresenceState>).detail);
      });
    });

    await textBlock(page).nth(0).click();
    await settle(page);

    const emitted = await page.evaluate(
      () =>
        (window as unknown as Record<string, unknown>)
          .__presenceEvents as LocalPresenceState[]
    );
    expect(
      emitted.some(
        (e) =>
          e.mode === "edit" &&
          e.target.type === "block" &&
          e.target.blockId === block1Id
      )
    ).toBe(true);

    // Set 6 collaborators (including self, which must be filtered out -> 5 peers -> 4 avatars + "+1").
    const peers: CollaboratorPresence[] = [
      {
        color: "#2563eb",
        editing: true,
        mode: "edit",
        name: "Maya Lin",
        target: { blockId: block2Id, type: "block" },
        userId: "u-maya",
      },
      {
        color: "#facc15",
        mode: "edit",
        name: "Dev Patel",
        target: { rowId: row1Id, type: "row" },
        userId: "u-dev",
      },
      {
        color: "#059669",
        mode: "edit",
        name: "Clara Diaz",
        target: { type: "email" },
        userId: "u-clara",
      },
      {
        color: "#7c3aed",
        mode: "check",
        name: "Noah Kim",
        userId: "u-noah",
      },
      {
        color: "#dc2626",
        mode: "edit",
        name: "Hana Sato",
        target: { rowId: row2Id, type: "row" },
        userId: "u-hana",
      },
      {
        color: "#111827",
        name: "Local Me",
        userId: "u-self",
      },
    ];

    await canvas(page).evaluate(
      (el, { list }) => {
        const editor = el as MailquiltEditor;
        editor.currentUser = { id: "u-self", name: "Local Me" };
        editor.presence = list;
      },
      { list: peers }
    );
    await settle(page);

    const stack = canvas(page).getByTestId("presence-stack");
    await expect(stack).toBeVisible();
    await expect(stack).toContainText("+1");

    // Canvas peer pills show clean names with WCAG-contrasted ink on dark blue vs bright yellow.
    const pills = canvas(page).getByTestId("peer-pill");
    await expect(pills).toHaveCount(3);
    const pillInks = await pills.evaluateAll((nodes) =>
      nodes.map((node) => ({
        ink: getComputedStyle(node).color,
        text: node.textContent?.trim() ?? "",
      }))
    );
    const mayaPill = pillInks.find((p) => p.text === "Maya Lin");
    const devPill = pillInks.find((p) => p.text === "Dev Patel");
    expect(mayaPill?.ink).toBe("rgb(255, 255, 255)");
    expect(devPill?.ink).toBe("rgb(20, 22, 26)");

    // Clear Block selection so Email is active, verify full editor passes axe-core
    // with presence stack, canvas peer pills, and open Collaborators popover.
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).select(null);
    });
    await checkAxe(page);

    await stack.click();
    const popover = canvas(page).getByTestId("presence-popover");
    await expect(popover).toBeVisible();
    await checkAxe(page);

    await popover.getByRole("button", { name: /Maya Lin/u }).click();
    await expect(popover).toHaveCount(0);
    const sel = await canvas(page).evaluate((el) =>
      (el as MailquiltEditor).getSelection()
    );
    expect(sel).toStrictEqual({ blockId: block2Id });

    // Imperative setPresence() adds a peer and clearPresence() removes it.
    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).setPresence("u-imp", {
        color: "#0f766e",
        name: "Imperative Peer",
      });
    });
    await expect(stack).toContainText("+2");

    await canvas(page).evaluate((el) => {
      (el as MailquiltEditor).clearPresence();
    });
    await expect(stack).toContainText("+1");

    // Escape closes popover and restores focus to trigger.
    await stack.click();
    await expect(popover).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(popover).toHaveCount(0);
    await expect(stack).toBeFocused();
  });

  test("supports threaded comment pins, Review panel CRUD, error draft recovery, dark theme, and axe-core WCAG 2.2 AA", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await openTestPage(page);
    await setEmail(page, [[["Headline copy"]], [["Footer note"]]]);

    const doc = (await currentValue(page)) as BlocksDocument;
    const row2Id = doc.rows[1]?.id ?? "";
    const block1Id = doc.rows[0]?.columns[0]?.blocks[0]?.id ?? "";

    const initialThreads: CommentThread[] = [
      {
        id: "t-1",
        messages: [
          {
            author: { color: "#2563eb", id: "u-maya", name: "Maya Lin" },
            body: "Tighten the opening line before send.",
            createdAt: new Date(Date.now() - 120_000).toISOString(),
            id: "m-1",
          },
        ],
        resolved: false,
        target: { blockId: block1Id, type: "block" },
      },
      {
        id: "t-2",
        messages: [
          {
            author: { color: "#059669", id: "u-me", name: "Alex Rivera" },
            body: "Double-check footer spacing on phone.",
            createdAt: new Date(Date.now() - 300_000).toISOString(),
            id: "m-2",
          },
        ],
        resolved: false,
        target: { rowId: row2Id, type: "row" },
      },
      {
        id: "t-3",
        messages: [
          {
            author: { color: "#7c3aed", id: "u-clara", name: "Clara Diaz" },
            body: "Approved subject line.",
            createdAt: new Date(Date.now() - 3_600_000).toISOString(),
            id: "m-3",
          },
        ],
        resolved: true,
        resolvedBy: { id: "u-me", name: "Alex Rivera" },
        target: { type: "email" },
      },
    ];

    await canvas(page).evaluate((el, threads) => {
      const editor = el as MailquiltEditor;
      const state = {
        failNextCreate: true,
        threads: structuredClone(threads),
      };
      (window as unknown as Record<string, unknown>).__commentState = state;
      const sync = () => {
        editor.comments = structuredClone(state.threads);
      };

      editor.currentUser = {
        color: "#059669",
        id: "u-me",
        name: "Alex Rivera",
      };
      editor.createComment = ({ body, target }) => {
        if (state.failNextCreate) {
          state.failNextCreate = false;
          throw new Error("Offline — try again");
        }
        state.threads.push({
          id: `t-${state.threads.length + 1}`,
          messages: [
            {
              author: { color: "#059669", id: "u-me", name: "Alex Rivera" },
              body,
              createdAt: new Date().toISOString(),
              id: `m-new-${Date.now()}`,
            },
          ],
          resolved: false,
          target,
        });
        sync();
      };
      editor.replyToComment = ({ body, threadId }) => {
        state.threads = state.threads.map((thread) =>
          thread.id === threadId
            ? {
                ...thread,
                messages: [
                  ...thread.messages,
                  {
                    author: {
                      color: "#059669",
                      id: "u-me",
                      name: "Alex Rivera",
                    },
                    body,
                    createdAt: new Date().toISOString(),
                    id: `m-reply-${Date.now()}`,
                  },
                ],
              }
            : thread
        );
        sync();
      };
      editor.resolveComment = ({ resolved, threadId }) => {
        state.threads = state.threads.map((thread) =>
          thread.id === threadId
            ? {
                ...thread,
                resolved,
                resolvedBy: resolved
                  ? { id: "u-me", name: "Alex Rivera" }
                  : undefined,
              }
            : thread
        );
        sync();
      };
      editor.deleteComment = ({ messageId, threadId }) => {
        state.threads = messageId
          ? state.threads.map((thread) =>
              thread.id === threadId
                ? {
                    ...thread,
                    messages: thread.messages.filter((m) => m.id !== messageId),
                  }
                : thread
            )
          : state.threads.filter((t) => t.id !== threadId);
        sync();
      };
      sync();
    }, initialThreads);
    await settle(page);

    // Top-bar toggle shows 2 open threads, and margin pins appear on Block 1 & Row 2.
    const toggle = canvas(page).getByTestId("comments-toggle");
    await expect(toggle).toContainText("2");
    const pins = canvas(page).getByTestId("comment-pin");
    await expect(pins).toHaveCount(2);

    // Measure paper width before opening Comments panel -> must not squeeze when panel swaps right dock.
    const paperWidthBefore = await canvas(page)
      .getByTestId("email")
      .evaluate((el) => Math.round(el.getBoundingClientRect().width));

    await pins.first().click();
    const panel = canvas(page).getByTestId("comments-panel");
    await expect(panel).toBeVisible();

    const paperWidthAfter = await canvas(page)
      .getByTestId("email")
      .evaluate((el) => Math.round(el.getBoundingClientRect().width));
    expect(paperWidthAfter).toBe(paperWidthBefore);

    // Axe-core clean in Light theme.
    await checkAxe(page);

    // Reply inside active thread via Mod+Enter.
    const replyInput = panel.getByTestId("comment-reply-input");
    await expect(replyInput).toBeVisible();
    await replyInput.fill("Shortened to 6 words.");
    await replyInput.press("ControlOrMeta+Enter");
    await expect(panel).toContainText("Shortened to 6 words.");
    await expect(replyInput).toHaveValue("");

    // New comment error recovery preserves typed draft, then retry succeeds.
    const newInput = panel.getByTestId("comment-new-input");
    await newInput.fill("Ready for legal review");
    await panel.getByTestId("comment-new-submit").click();
    await expect(panel.getByTestId("comment-composer-error")).toContainText(
      "Offline — try again"
    );
    await expect(newInput).toHaveValue("Ready for legal review");

    await panel.getByTestId("comment-new-submit").click();
    await expect(panel).toContainText("Ready for legal review");
    await expect(toggle).toContainText("3");

    // Failing resolve on an inactive thread still renders a visible role="alert" error.
    await canvas(page).evaluate((el) => {
      const editor = el as MailquiltEditor;
      const orig = editor.resolveComment;
      editor.resolveComment = (input) => {
        editor.resolveComment = orig;
        throw new Error(`Resolve blocked for ${input.threadId}`);
      };
    });
    await panel.getByTestId("resolve-thread").nth(1).click();
    const threadError = panel.getByTestId("comment-thread-error");
    await expect(threadError).toContainText("Resolve blocked");
    const errorBg = await threadError.evaluate(
      (el) => getComputedStyle(el).backgroundColor
    );
    expect(errorBg).not.toBe("rgba(0, 0, 0, 0)");

    // Resolve thread -> check Resolved tab via keyboard ArrowRight.
    await panel.getByTestId("resolve-thread").first().click();
    await expect(toggle).toContainText("2");

    const openTab = panel.getByTestId("comments-tab-open");
    await openTab.focus();
    await page.keyboard.press("ArrowRight");
    const resolvedTab = panel.getByTestId("comments-tab-resolved");
    await expect(resolvedTab).toHaveAttribute("aria-selected", "true");
    await expect(panel).toContainText("Resolved by Alex Rivera");

    // Dark theme axe-core check with panel open.
    await setTheme(page, "dark");
    await checkAxe(page);

    // Escape closes panel and restores focus to top-bar Comments trigger.
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(toggle).toBeFocused();
  });

  test("works cleanly on phones (390px and 320px) with bottom sheets, zero overflow, and axe-core pass", async ({
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await page.goto("/shell.html");
    await page.evaluate(() => {
      const frame = document.querySelector<HTMLElement>(
        '[data-testid="frame"]'
      );
      if (frame) {
        frame.style.width = "100%";
        frame.style.height = "100vh";
      }
    });
    const shellEl = page.locator("mailquilt-shell");
    const email = emailWith([[["Phone review email"]]]);
    const block1Id = email.rows[0]?.columns[0]?.blocks[0]?.id ?? "";

    await shellEl.evaluate(
      (el, { b1Id, doc }) => {
        const editor = el as MailquiltShell;
        editor.value = doc;
        editor.presence = [
          {
            color: "#2563eb",
            name: "Maya Lin",
            target: { blockId: b1Id, type: "block" },
            userId: "u-maya",
          },
        ];
        editor.comments = [
          {
            id: "t-phone",
            messages: [
              {
                author: { color: "#2563eb", id: "u-maya", name: "Maya Lin" },
                body: "Check mobile font size.",
                createdAt: new Date().toISOString(),
                id: "m-phone",
              },
            ],
            resolved: false,
            target: { blockId: b1Id, type: "block" },
          },
        ];
        editor.createComment = () => {};
      },
      { b1Id: block1Id, doc: email }
    );
    await settle(page);

    // Verify no horizontal overflow at 390px.
    const overflow390 = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(overflow390).toBe(false);

    // Open Comments bottom sheet and verify >= 16px textarea + axe-core in light & dark.
    await shellEl.getByTestId("comments-toggle").click();
    const sheet = shellEl.getByTestId("comments-sheet");
    await expect(sheet).toBeVisible();
    const fontSize = await sheet
      .getByTestId("comment-new-input")
      .evaluate((el) =>
        Number(getComputedStyle(el).fontSize.replace("px", ""))
      );
    expect(fontSize).toBeGreaterThanOrEqual(16);
    await checkAxe(page, "mailquilt-shell");

    await shellEl.evaluate((el) => {
      (el as MailquiltShell).theme = "dark";
    });
    await checkAxe(page, "mailquilt-shell");
    await shellEl.evaluate((el) => {
      (el as MailquiltShell).theme = "light";
    });

    // Closing Comments sheet returns focus to the top-bar Comments button.
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(shellEl.getByTestId("comments-toggle")).toBeFocused();

    // Open top menu -> Collaborators bottom sheet -> Done restores focus to top menu button.
    await shellEl.locator('[data-place="topMenuButton"]').click();
    await shellEl.getByTestId("phone-collaborators-item").click();
    const presenceSheet = shellEl.getByTestId("presence-sheet");
    await expect(presenceSheet).toBeVisible();
    await checkAxe(page, "mailquilt-shell");

    await presenceSheet.getByRole("button", { name: "Done" }).click();
    await expect(presenceSheet).toHaveCount(0);
    await expect(shellEl.locator('[data-place="topMenuButton"]')).toBeFocused();

    // Narrow 320px phone check: zero horizontal overflow across full viewport.
    await page.setViewportSize(NARROW_PHONE);
    await settle(page);
    const overflow320 = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth
    );
    expect(overflow320).toBe(false);

    // Tablet 768px check: Shell top bar keeps Export and More completely inside viewport.
    await page.setViewportSize({ height: 900, width: 768 });
    await settle(page);
    const exportBox = await shellEl
      .getByRole("button", { name: "Export" })
      .boundingBox();
    expect(exportBox).not.toBeNull();
    expect(
      (exportBox?.x ?? 9999) + (exportBox?.width ?? 9999)
    ).toBeLessThanOrEqual(768);
  });

  test("mounts richTextPlugins ProseMirror seam with managesRemoteSync and destroy() lifecycle", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await openTestPage(page);
    await setEmail(page, [[["Plugin target text"]]]);
    const doc = (await currentValue(page)) as BlocksDocument;
    const blockId = doc.rows[0]?.columns[0]?.blocks[0]?.id ?? "";

    // Attach a real ProseMirror Plugin that decorates the view and marks managesRemoteSync: true.
    const mountedInfo = await canvas(page).evaluate(async (el) => {
      const { Decoration, DecorationSet, Plugin } = (
        window as unknown as Record<string, unknown>
      ).__prosemirrorTest as {
        Decoration: typeof import("prosemirror-view").Decoration;
        DecorationSet: typeof import("prosemirror-view").DecorationSet;
        Plugin: typeof import("prosemirror-state").Plugin;
      };
      const editor = el as MailquiltEditor;
      const calls: {
        blockId: string;
        blockType: string;
        destroyed: boolean;
      }[] = [];
      (window as unknown as Record<string, unknown>).__pluginCalls = calls;

      editor.richTextPlugins = ({ blockId: id, blockType }) => {
        const record = { blockId: id, blockType, destroyed: false };
        calls.push(record);
        const plugin = new Plugin({
          props: {
            decorations: (state) =>
              DecorationSet.create(state.doc, [
                Decoration.node(0, state.doc.content.size, {
                  "data-custom-pm-plugin": id,
                }),
              ]),
          },
        });
        return {
          destroy: () => {
            record.destroyed = true;
          },
          managesRemoteSync: true,
          plugins: [plugin],
        };
      };
      await editor.updateComplete;
      return calls;
    });

    expect(mountedInfo).toStrictEqual([
      { blockId, blockType: "text", destroyed: false },
    ]);

    // Verify ProseMirror plugin decoration is live in the DOM.
    await expect(
      canvas(page).locator(`[data-custom-pm-plugin="${blockId}"]`)
    ).toHaveCount(1);

    // Because managesRemoteSync is true, applyRemote() updates document JSON without clobbering the ProseMirror DOM.
    await canvas(page).evaluate(
      (el, { bId, next }) => {
        const editor = el as MailquiltEditor;
        const current = editor.value as BlocksDocument;
        const prev = current.rows[0]?.columns[0]?.blocks[0];
        if (prev && prev.type === "text") {
          editor.applyRemote([
            {
              blockId: bId,
              previousProps: { content: prev.props.content },
              props: { content: next },
              type: "setProps",
            },
          ]);
        }
      },
      { bId: blockId, next: docWith("Overwritten remotely") }
    );
    await expect(textBlock(page).nth(0)).toHaveText("Plugin target text");

    // Clearing richTextPlugins destroys the plugin binding cleanly.
    const destroyed = await canvas(page).evaluate(async (el) => {
      const editor = el as MailquiltEditor;
      editor.richTextPlugins = undefined;
      await editor.updateComplete;
      return (
        (window as unknown as Record<string, unknown>).__pluginCalls as {
          destroyed: boolean;
        }[]
      )[0]?.destroyed;
    });
    expect(destroyed).toBe(true);
  });

  test("forwards collaboration APIs and presence events on <mailquilt-shell>", async ({
    page,
  }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/shell.html");
    const shell = page.locator("mailquilt-shell");
    const email = emailWith([[["Shell collab"]]]);

    const result = await shell.evaluate(async (el, doc) => {
      const s = el as MailquiltShell;
      let sawPresence = false;
      const origins: string[] = [];
      s.addEventListener("mq-presence", () => {
        sawPresence = true;
      });
      s.subscribeOperations((_ops, meta) => {
        origins.push(meta.origin);
      });
      s.value = doc;
      s.setPresence("u-peer", { color: "#2563eb", name: "Shell Peer" });
      const block = doc.rows[0]?.columns[0]?.blocks[0];
      if (block) {
        s.select({ blockId: block.id });
      }
      await s.updateComplete;
      const inner = s.shadowRoot?.querySelector("mailquilt-editor") as
        | MailquiltEditor
        | undefined;
      await inner?.updateComplete;
      const remote =
        block && block.type === "text"
          ? s.applyRemote([
              {
                blockId: block.id,
                previousProps: { content: block.props.content },
                props: {
                  content: {
                    content: [
                      {
                        content: [{ text: "Remote via shell", type: "text" }],
                        type: "paragraph",
                      },
                    ],
                    type: "doc",
                  },
                },
                type: "setProps",
              },
            ])
          : { code: "invalidOperation", ok: false, reason: "no block" };
      return { origins, remote, sawPresence };
    }, email);

    expect(result.remote).toStrictEqual({ appliedCount: 1, ok: true });
    expect(result.origins).toStrictEqual(["remote"]);
    expect(result.sawPresence).toBe(true);
    await expect(shell.getByTestId("presence-stack")).toBeVisible();
  });
});
