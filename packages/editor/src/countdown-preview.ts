import { MERGE_TAG } from "@mailquilt/core/internal";
import { css, html, LitElement, nothing } from "lit";
import type { PropertyValues, TemplateResult } from "lit";

import { styleProperties } from "./style-properties.js";

const EXACT_MERGE_TAG = new RegExp(`^${MERGE_TAG.source}$`, "u");

const pad2 = (value: number) =>
  String(Math.max(0, Math.floor(value))).padStart(2, "0");

export const computeCountdownParts = (targetDate: string, nowMs: number) => {
  const trimmed = targetDate.trim();
  if (EXACT_MERGE_TAG.test(trimmed)) {
    return {
      expired: false,
      isTag: true,
      parts: { days: 0, hours: 0, minutes: 0, seconds: 0 },
    };
  }
  const targetMs = Date.parse(trimmed);
  if (Number.isNaN(targetMs)) {
    return {
      expired: false,
      isTag: false,
      parts: { days: 0, hours: 0, minutes: 0, seconds: 0 },
    };
  }
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) {
    return {
      expired: true,
      isTag: false,
      parts: { days: 0, hours: 0, minutes: 0, seconds: 0 },
    };
  }
  const totalSeconds = Math.floor(diffMs / 1000);
  return {
    expired: false,
    isTag: false,
    parts: {
      days: Math.floor(totalSeconds / 86_400),
      hours: Math.floor((totalSeconds % 86_400) / 3600),
      minutes: Math.floor((totalSeconds % 3600) / 60),
      seconds: totalSeconds % 60,
    },
  };
};

const renderCountdownLabel = (trimmedLabel: string, labelColor: string) =>
  trimmedLabel
    ? html`<p
        class="countdown-label"
        style=${styleProperties({ color: labelColor })}
      >
        ${trimmedLabel}
      </p>`
    : nothing;

const renderCountdownDigits = (
  visualStyle: "boxed" | "minimal" | "pill",
  units: readonly { label: string; value: string }[],
  colors: { bg: string; digitColor: string; labelColor: string }
): TemplateResult => {
  if (visualStyle === "minimal") {
    return html`<div class="countdown-minimal" data-style="minimal">
      ${units.map(
        ({ label, value }, index) => html`
          ${
            index > 0
              ? html`<span
                  aria-hidden="true"
                  class="countdown-colon"
                  style=${styleProperties({ color: colors.labelColor })}
                  >:</span
                >`
              : nothing
          }
          <div class="countdown-unit">
            <span
              class="countdown-minimal-digit"
              style=${styleProperties({ color: colors.digitColor })}
              >${value}</span
            >
            <span
              class="countdown-unit-label"
              style=${styleProperties({ color: colors.labelColor })}
              >${label}</span
            >
          </div>
        `
      )}
    </div>`;
  }
  if (visualStyle === "pill") {
    const summary = units
      .map(({ label, value }) => `${value}${label.charAt(0).toLowerCase()}`)
      .join(" : ");
    return html`<span
      class="countdown-pill"
      data-style="pill"
      style=${styleProperties({
        "background-color": colors.bg,
        color: colors.digitColor,
      })}
      >${summary}</span
    >`;
  }
  return html`<div class="countdown-tiles" data-style="boxed">
    ${units.map(
      ({ label, value }) => html`
        <div class="countdown-unit">
          <span
            class="countdown-digit-box"
            style=${styleProperties({
              "background-color": colors.bg,
              color: colors.digitColor,
            })}
            >${value}</span
          >
          <span
            class="countdown-unit-label"
            style=${styleProperties({ color: colors.labelColor })}
            >${label}</span
          >
        </div>
      `
    )}
  </div>`;
};

/**
 * Self-contained live-ticking Countdown preview element (`<mq-countdown-preview>`).
 * Ticks only its own digits every second without re-rendering `<mailquilt-editor>`,
 * pauses when hidden or under `prefers-reduced-motion`, and always reads fresh
 * `Date.now()` on every render so expired countdowns are never stale.
 */
export class MqCountdownPreview extends LitElement {
  static override properties = {
    active: { type: Boolean },
    bg: { type: String },
    daysLabel: { attribute: false },
    digitColor: { type: String },
    expiredMessage: { attribute: false },
    fontFamily: { attribute: false },
    hoursLabel: { attribute: false },
    imageAlt: { attribute: false },
    imageUrl: { attribute: false },
    label: { attribute: false },
    labelColor: { type: String },
    langCode: { attribute: false },
    minLabel: { attribute: false },
    secLabel: { attribute: false },
    targetDate: { attribute: false },
    visualStyle: { attribute: false },
  };

  static override styles = css`
    :host {
      display: block;
    }

    .countdown-wrap {
      text-align: center;
      -webkit-user-select: none;
      user-select: none;
    }

    .countdown-label {
      font-size: 13px;
      font-weight: 600;
      line-height: 18px;
      margin: 0 0 10px;
    }

    .countdown-expired {
      font-size: 16px;
      font-weight: 600;
      line-height: 24px;
      margin: 0;
    }

    .countdown-tiles {
      display: inline-flex;
      flex-wrap: wrap;
      font-variant-numeric: tabular-nums;
      gap: 10px;
      justify-content: center;
    }

    .countdown-unit {
      align-items: center;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .countdown-digit-box {
      border-radius: 6px;
      font-size: 24px;
      font-variant-numeric: tabular-nums;
      font-weight: 700;
      line-height: 28px;
      min-width: 52px;
      padding: 10px 14px;
      text-align: center;
    }

    .countdown-unit-label {
      font-size: 11px;
      letter-spacing: 0.06em;
      line-height: 14px;
      text-transform: uppercase;
    }

    .countdown-minimal {
      align-items: flex-start;
      display: inline-flex;
      font-variant-numeric: tabular-nums;
      gap: 8px;
      justify-content: center;
    }

    .countdown-minimal-digit {
      font-size: 24px;
      font-variant-numeric: tabular-nums;
      font-weight: 700;
      line-height: 28px;
    }

    .countdown-colon {
      font-size: 22px;
      font-weight: 700;
      line-height: 28px;
    }

    .countdown-pill {
      border-radius: 999px;
      display: inline-block;
      font-size: 18px;
      font-variant-numeric: tabular-nums;
      font-weight: 700;
      letter-spacing: 0.04em;
      line-height: 24px;
      padding: 10px 20px;
    }

    .countdown-img {
      display: block;
      height: auto;
      margin: 0 auto;
      max-width: 100%;
    }
  `;

  declare active: boolean;
  declare bg: string;
  declare daysLabel: string;
  declare digitColor: string;
  declare expiredMessage: string;
  declare fontFamily: string;
  declare hoursLabel: string;
  declare imageAlt: string;
  declare imageUrl: string;
  declare label: string;
  declare labelColor: string;
  declare langCode: string;
  declare minLabel: string;
  declare secLabel: string;
  declare targetDate: string;
  declare visualStyle: "boxed" | "minimal" | "pill";

  #timer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    super();
    this.active = true;
    this.bg = "#14161a";
    this.daysLabel = "Days";
    this.digitColor = "#ffffff";
    this.expiredMessage = "";
    this.fontFamily = "";
    this.hoursLabel = "Hours";
    this.imageAlt = "";
    this.imageUrl = "";
    this.label = "";
    this.labelColor = "#52525b";
    this.langCode = "";
    this.minLabel = "Min";
    this.secLabel = "Sec";
    this.targetDate = "";
    this.visualStyle = "boxed";
  }

  override connectedCallback() {
    super.connectedCallback();
    this.ownerDocument.addEventListener(
      "visibilitychange",
      this.#onVisibilityChange
    );
    this.#syncTimer();
  }

  override disconnectedCallback() {
    this.#stopTimer();
    this.ownerDocument.removeEventListener(
      "visibilitychange",
      this.#onVisibilityChange
    );
    super.disconnectedCallback();
  }

  protected override updated(_changed: PropertyValues<this>) {
    this.#syncTimer();
  }

  readonly #onVisibilityChange = () => {
    this.#syncTimer();
    if (!this.ownerDocument.hidden) {
      this.requestUpdate();
    }
  };

  #stopTimer() {
    if (this.#timer !== undefined) {
      clearInterval(this.#timer);
      this.#timer = undefined;
    }
  }

  #syncTimer() {
    const view = this.ownerDocument.defaultView;
    const reducedMotion =
      view?.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const hasImage = this.imageUrl.trim() !== "";
    const state = computeCountdownParts(this.targetDate, Date.now());
    const shouldTick =
      this.isConnected &&
      this.active &&
      !this.ownerDocument.hidden &&
      !reducedMotion &&
      !hasImage &&
      !state.expired &&
      !state.isTag;

    if (!shouldTick) {
      this.#stopTimer();
      return;
    }
    if (this.#timer === undefined) {
      this.#timer = setInterval(() => {
        if (!this.isConnected || this.ownerDocument.hidden) {
          this.#stopTimer();
          return;
        }
        const latest = computeCountdownParts(this.targetDate, Date.now());
        if (latest.expired || latest.isTag) {
          this.#stopTimer();
        }
        this.requestUpdate();
      }, 1000);
    }
  }

  override render() {
    const trimmedLabel = this.label.trim();
    const fontStyle = styleProperties({ "font-family": this.fontFamily });

    if (this.imageUrl.trim()) {
      return html`
        <div
          class="countdown-wrap"
          data-testid="countdown-block"
          lang=${this.langCode || nothing}
          style=${fontStyle}
        >
          ${renderCountdownLabel(trimmedLabel, this.labelColor)}
          <img
            alt=${this.imageAlt}
            class="countdown-img"
            draggable="false"
            src=${this.imageUrl}
          />
        </div>
      `;
    }

    const { expired, isTag, parts } = computeCountdownParts(
      this.targetDate,
      Date.now()
    );

    if (expired) {
      return html`
        <div
          class="countdown-wrap"
          data-expired="true"
          data-testid="countdown-block"
          lang=${this.langCode || nothing}
          style=${fontStyle}
        >
          <p
            class="countdown-expired"
            style=${styleProperties({ color: this.labelColor })}
          >
            ${this.expiredMessage}
          </p>
        </div>
      `;
    }

    const fmt = (n: number) => (isTag ? "--" : pad2(n));
    const units = [
      { label: this.daysLabel, value: fmt(parts.days) },
      { label: this.hoursLabel, value: fmt(parts.hours) },
      { label: this.minLabel, value: fmt(parts.minutes) },
      { label: this.secLabel, value: fmt(parts.seconds) },
    ];

    return html`
      <div
        class="countdown-wrap"
        data-testid="countdown-block"
        lang=${this.langCode || nothing}
        style=${fontStyle}
      >
        ${renderCountdownLabel(trimmedLabel, this.labelColor)}
        ${renderCountdownDigits(this.visualStyle, units, {
          bg: this.bg,
          digitColor: this.digitColor,
          labelColor: this.labelColor,
        })}
      </div>
    `;
  }
}

let countdownDefined = false;

/** Registers `<mq-countdown-preview>` once in browsers without relying on module side effects. */
export const ensureCountdownPreviewDefined = () => {
  if (countdownDefined || typeof customElements === "undefined") {
    return;
  }
  if (!customElements.get("mq-countdown-preview")) {
    customElements.define("mq-countdown-preview", MqCountdownPreview);
  }
  countdownDefined = true;
};

ensureCountdownPreviewDefined();
