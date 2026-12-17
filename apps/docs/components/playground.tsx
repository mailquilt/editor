import { createEditor, createEmail } from "@mailquilt/core";
import type { MailquiltShell } from "@mailquilt/editor";
import { importHtml } from "@mailquilt/importers";
import {
  SAVED_ROWS,
  STARTER_EMAILS,
  TEMPLATE_MERGE_TAGS,
} from "@mailquilt/templates";
import { withBase } from "blume/components/islands/base-path.ts";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { CSSProperties } from "react";

import {
  clearPlaygroundDocument,
  peekPlaygroundDocument,
} from "../site/playground-handoff";
import { paragraph } from "../site/rich-text";
import { readSiteTheme, watchSiteTheme } from "../site/site-theme";
import type { SiteTheme } from "../site/site-theme";

// Prefixed, because other apps on the same origin, such as other projects on
// localhost, share its localStorage.
const SAVED_EMAIL_KEY = "mailquilt:playground:email";

/**
 * An editorial Northbound Coffee Roasters starter email: hero photography,
 * serif heading, personalized merge tag, primary CTA button, and a two-column
 * tasting-notes row so every Studio v2 feature can be tried immediately.
 */
const heroImageUrl = () => {
  const path = withBase("/img/northbound-coffee.jpg");
  return typeof window === "undefined"
    ? new URL(path, "https://editor.mailquilt.com").href
    : new URL(path, window.location.origin).href;
};

const createStarterEmail = () => {
  const editor = createEditor({ document: createEmail() });
  editor.apply({
    settings: {
      backgroundColor: "#f7f5f0",
      language: "en",
      preheader: "Washed Guji lots roasted fresh Tuesday morning.",
    },
    type: "updateEmailSettings",
  });
  editor.apply({
    style: {
      buttonBackgroundColor: "#1c1917",
      buttonBorderRadius: 8,
      emailBackgroundColor: "#ffffff",
      heading1FontSize: 28,
      headingFontFamily: "Georgia, 'Times New Roman', serif",
      textColor: "#47443e",
      textFontSize: 15,
    },
    type: "updateEmailStyle",
  });
  const textId = editor.getDocument().rows[0]?.columns[0]?.blocks[0]?.id;
  const hero = editor.apply({
    blockType: "image",
    rowIndex: 0,
    type: "insertBlockInNewRow",
  });
  const heading = editor.apply({
    blockType: "heading",
    rowIndex: 1,
    type: "insertBlockInNewRow",
  });
  const button = editor.apply({
    blockType: "button",
    rowIndex: 3,
    type: "insertBlockInNewRow",
  });
  const notesRow = editor.apply({
    index: 4,
    layout: "50/50",
    type: "insertRow",
  });
  const changes: [string | undefined, Record<string, unknown>][] = [
    [
      hero.ok ? hero.createdId : undefined,
      {
        alt: "Three pour-over coffees held together over a wooden table",
        src: heroImageUrl(),
      },
    ],
    [
      heading.ok ? heading.createdId : undefined,
      {
        content: paragraph("First washed lots from Guji have landed."),
        level: 1,
      },
    ],
    [
      textId,
      {
        content: paragraph(
          "Hi {{first_name}}, we cupped our first spring arrival at dawn — white peach, bergamot blossom, and a clean honey finish. Roasted to order every Tuesday morning."
        ),
      },
    ],
    [
      button.ok ? button.createdId : undefined,
      {
        align: "left",
        href: "https://northbound.example/guji",
        label: "Order the spring lot",
      },
    ],
  ];
  for (const [blockId, props] of changes) {
    if (blockId !== undefined) {
      editor.apply({ blockId, props, type: "updateBlockProps" });
    }
  }
  if (notesRow.ok) {
    const row = editor.getDocument().rows.at(4);
    const [firstCol, secondCol] = row?.columns ?? [];
    const colA = firstCol?.id;
    const colB = secondCol?.id;
    if (colA) {
      const origin = editor.apply({
        blockType: "text",
        columnId: colA,
        index: 0,
        type: "insertBlock",
      });
      if (origin.ok && origin.createdId !== undefined) {
        editor.apply({
          blockId: origin.createdId,
          props: { content: paragraph("Origin — Uraga, Guji · 2,150 m") },
          type: "updateBlockProps",
        });
      }
    }
    if (colB) {
      const tasting = editor.apply({
        blockType: "text",
        columnId: colB,
        index: 0,
        type: "insertBlock",
      });
      if (tasting.ok && tasting.createdId !== undefined) {
        editor.apply({
          blockId: tasting.createdId,
          props: {
            content: paragraph("Tasting notes — White peach, jasmine, cocoa"),
          },
          type: "updateBlockProps",
        });
      }
    }
  }
  return editor.getDocument();
};

/** Made once, so a re-render can't hand the Shell a different email. */
const STARTER_EMAIL = createStarterEmail();

/**
 * A few Google Fonts, as a Host app would offer its brand's, each falling back
 * to a system font of the same kind.
 */
const PLAYGROUND_FONTS = [
  {
    fallback: "Georgia, 'Times New Roman', serif",
    name: "DM Serif Display",
    url: "https://fonts.googleapis.com/css2?family=DM+Serif+Display&display=swap",
  },
  {
    fallback: "Georgia, 'Times New Roman', serif",
    name: "Fraunces",
    url: "https://fonts.googleapis.com/css2?family=Fraunces:wght@400;700&display=swap",
  },
  {
    fallback: "Arial, Helvetica, sans-serif",
    name: "Inter",
    url: "https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap",
  },
];

/**
 * The site's own editor wears the site's color, set with theme tokens. React's
 * types name no custom properties, which it sets as they are.
 */
const SITE_ACCENT = {
  "--mq-accent": "var(--site-accent)",
} as CSSProperties;

/**
 * The Shell where the editor always was, below the page's title, or why it
 * isn't there.
 */
const getServerTheme = (): SiteTheme => "light";

/** Only called from an effect, so a server never runs the editor. */
const loadEditor = () => import("@mailquilt/editor");

const useIsomorphicLayoutEffect =
  typeof document === "undefined" ? useEffect : useLayoutEffect;

const Playground = () => {
  const [ready, setReady] = useState(
    () =>
      typeof customElements !== "undefined" &&
      customElements.get("mailquilt-shell") !== undefined
  );
  const [failed, setFailed] = useState<string>();
  const [handedOff, setHandedOff] = useState(() => peekPlaygroundDocument());
  const shellRef = useRef<MailquiltShell | null>(null);
  const theme = useSyncExternalStore(
    watchSiteTheme,
    readSiteTheme,
    getServerTheme
  );

  // Apply a staged converter/template handoff synchronously before the browser
  // paints so a stale localStorage draft or starter email never flashes first.
  useIsomorphicLayoutEffect(() => {
    if (!(ready && handedOff)) {
      return;
    }
    const shell = shellRef.current;
    if (!shell) {
      return;
    }
    // Reading `.value` triggers `#ensureOpened()` (loading any saved draft
    // synchronously) so assigning `handedOff` immediately overrides it.
    void shell.value;
    shell.value = handedOff;
    clearPlaygroundDocument();
    setHandedOff(undefined);
  }, [handedOff, ready]);

  useEffect(() => {
    if (ready) {
      return;
    }
    let cancelled = false;
    const load = async () => {
      try {
        await loadEditor();
        if (!cancelled) {
          setReady(true);
        }
      } catch (error) {
        if (!cancelled) {
          setFailed(error instanceof Error ? error.message : String(error));
        }
      }
    };
    load();
    return () => {
      // oxlint-disable-next-line react/immutability -- React's own pattern for ignoring an effect's late result.
      cancelled = true;
    };
  }, [ready]);

  if (failed !== undefined) {
    return (
      <div className="playground-failed" role="alert">
        <p>The Playground couldn&apos;t start. Reload the page to try again.</p>
        <p className="site-small site-muted">{failed}</p>
      </div>
    );
  }

  return (
    // No side padding, so the editor lines up with the page's title.
    <div className="playground">
      <div className="playground-shell">
        {ready ? (
          <mailquilt-shell
            allowHtmlMode
            fonts={PLAYGROUND_FONTS}
            heading="Your email"
            importHtml={importHtml}
            mergeTags={TEMPLATE_MERGE_TAGS}
            ref={shellRef}
            savedRows={SAVED_ROWS}
            save-key={SAVED_EMAIL_KEY}
            starterEmails={STARTER_EMAILS}
            style={SITE_ACCENT}
            theme={theme}
            value={STARTER_EMAIL}
          />
        ) : (
          <mailquilt-shell
            heading="Your email"
            save-key={handedOff ? undefined : SAVED_EMAIL_KEY}
            style={SITE_ACCENT}
            theme={theme}
          />
        )}
      </div>
    </div>
  );
};

export default Playground;
