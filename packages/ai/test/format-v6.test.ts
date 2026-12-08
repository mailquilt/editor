import { createEmail } from "@mailquilt/core";
import { describe, expect, it } from "vitest";

import {
  buildProposeEditsPrompt,
  buildTranslateEmailPrompt,
  createAiClient,
} from "../src/index.js";
import type { AiAdapter } from "../src/index.js";

describe("AI Format v6 — lock awareness & translateEmail", () => {
  it("documents lock modes and v6 commands in proposeEdits prompts", () => {
    const email = createEmail();
    const built = buildProposeEditsPrompt({
      document: email,
      prompt: "Update the intro copy",
    });
    expect(built.systemPrompt).toContain(
      "lock: { content?: boolean, design?: boolean }"
    );
    expect(built.systemPrompt).toContain("detachSyncedRow");
    expect(built.systemPrompt).toContain("setTranslation");
  });

  it("translates an email into a validated DocumentTranslation and setTranslation command", async () => {
    const email = createEmail();
    const blockId = email.rows[0]?.columns[0]?.blocks[0]?.id as string;
    const prompt = buildTranslateEmailPrompt({
      document: email,
      targetLanguage: "Arabic",
      targetLocale: "ar",
    });

    const adapter: AiAdapter = {
      complete: () =>
        Promise.resolve({
          json: {
            blocks: {
              [blockId]: {
                content: {
                  content: [
                    {
                      content: [{ text: "مرحباً بكم في نشرتنا", type: "text" }],
                      type: "paragraph",
                    },
                  ],
                  type: "doc",
                },
              },
            },
            direction: "rtl",
            preheader: "أهلاً بكم",
          },
          text: "",
        }),
    };

    const client = createAiClient(adapter);
    const result = await client.translateEmail({
      document: email,
      targetLanguage: "Arabic",
      targetLocale: "ar",
    });

    expect(prompt.userPrompt).toContain("Target locale: ar (Arabic)");
    expect(result.ok).toBe(true);
    expect(result.ok ? result.command.type : undefined).toBe("setTranslation");
    expect(result.ok ? result.translation.direction : undefined).toBe("rtl");
  });
});
