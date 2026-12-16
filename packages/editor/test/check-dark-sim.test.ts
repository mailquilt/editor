import { describe, expect, it } from "vitest";

import { simulateDarkModeHtml } from "../src/check-dark-sim.js";

const SAMPLE_HTML = `<!doctype html><html><head><title>Test</title></head><body style="background-color:#ffffff;color:#14161a"><div style="background-color:#14161a;color:#ffffff">Hero</div><table bgcolor="#ffffff"><tr><td style="background-color:#ffffff;color:#18181b;border:1px solid #e4e4e7">Body</td></tr></table></body></html>`;

describe(simulateDarkModeHtml, () => {
  it("returns light mode HTML unchanged", () => {
    expect(simulateDarkModeHtml(SAMPLE_HTML, "light")).toBe(SAMPLE_HTML);
  });

  it("darkens light surfaces deeply and lightens dark text in darken mode while keeping dark hero surfaces dark", () => {
    const simulated = simulateDarkModeHtml(SAMPLE_HTML, "darken");

    expect({
      cachesRepeatedCalls:
        simulateDarkModeHtml(SAMPLE_HTML, "darken") === simulated,
      darkensBgColorAttr: !simulated.includes('bgcolor="#ffffff"'),
      darkensBodyBg: !simulated.includes("background-color:#ffffff"),
      injectsStyle: simulated.includes('data-mq-dark-sim="darken"'),
      keepsDarkHeroBg: simulated.includes("background-color:#14161a"),
      lightensDarkText: !simulated.includes("color:#18181b"),
      mapsWhiteToDeepDark: simulated.includes("background-color:#1c1e23"),
    }).toStrictEqual({
      cachesRepeatedCalls: true,
      darkensBgColorAttr: true,
      darkensBodyBg: true,
      injectsStyle: true,
      keepsDarkHeroBg: true,
      lightensDarkText: true,
      mapsWhiteToDeepDark: true,
    });
  });

  it("injects full-inversion stylesheet with media counter-inversion in invert mode", () => {
    const simulated = simulateDarkModeHtml(SAMPLE_HTML, "invert");

    expect(simulated).toContain('data-mq-dark-sim="invert"');
    expect(simulated).toContain("filter:invert(1) hue-rotate(180deg)");
    expect(simulated).toContain("img,picture,video,svg");
  });

  it("preserves #hex fragments inside background url() declarations in darken mode", () => {
    const htmlWithBgUrl = `<div style="background:#ffffff url('https://cdn.example/hero.jpg#ffffff') center/cover no-repeat">Hero</div>`;
    const simulated = simulateDarkModeHtml(htmlWithBgUrl, "darken");

    expect(simulated).toContain("url('https://cdn.example/hero.jpg#ffffff')");
    expect(simulated).not.toContain("background:#ffffff");
  });
});
