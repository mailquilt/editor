import { describe, expect, it, vi } from "vitest";

import { createCustomBlockController } from "../src/custom-block-view.js";
import { createLinkForm } from "../src/format-bar.js";
import type { TextBlockView } from "../src/text-block-view.js";
import { createText } from "../src/text.js";

describe("editor readOnly & custom block draft hardening", () => {
  it("prevents createLinkForm from opening or mutating links when readOnly", () => {
    const focusField = vi.fn<() => void>();
    const focusText = vi.fn<() => void>();
    const setLink = vi.fn<() => void>();
    const removeLink = vi.fn<() => void>();
    const form = createLinkForm({
      editingText: () => false,
      focusField,
      focusText,
      isReadOnly: () => true,
      requestUpdate: vi.fn<() => void>(),
      view: () => ({ removeLink, setLink }) as unknown as TextBlockView,
    });

    form.open();
    form.submit("https://example.com");
    form.remove();

    expect(form.state).toBeUndefined();
    expect(focusField).not.toHaveBeenCalled();
    expect(focusText).not.toHaveBeenCalled();
    expect(setLink).not.toHaveBeenCalled();
    expect(removeLink).not.toHaveBeenCalled();
  });

  it("discards an active Custom Block draft via discardDraft() and returns false when clean", () => {
    const requestUpdate = vi.fn<() => void>();
    const controller = createCustomBlockController({
      apply: () => ({ ok: true }),
      requestUpdate,
      say: vi.fn<() => void>(),
      text: createText(() => {}),
    });

    const target = {
      dataset: { customDraftKey: "blk-1:title" },
      validity: { badInput: true },
      value: "bad",
    };
    const event = { target } as unknown as KeyboardEvent;

    const before = controller.discardDraft(event);
    controller.setDraft("blk-1", "title", "Unsaved");
    requestUpdate.mockClear();
    const discarded = controller.discardDraft(event);
    const after = controller.discardDraft(event);

    expect({
      after,
      before,
      discarded,
      draft: controller.draftOf("blk-1", "title"),
      updates: requestUpdate.mock.calls.length,
      value: target.value,
    }).toStrictEqual({
      after: false,
      before: false,
      discarded: true,
      draft: undefined,
      updates: 1,
      value: "",
    });
  });
});
