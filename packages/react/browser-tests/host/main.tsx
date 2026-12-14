import { StrictMode, useCallback, useState } from "react";
import { createRoot } from "react-dom/client";

import {
  BUILTIN_CUSTOM_BLOCKS,
  MailQuilt,
  MailQuiltShell,
  countdownBlock,
  defineCustomBlock,
} from "../../src/index.js";
import type {
  BlocksDocument,
  EmailDocument,
  MailQuiltElement,
  MailQuiltShellElement,
  ShellAction,
} from "../../src/index.js";

type Document = BlocksDocument;

const emailWith = (text: string): Document => ({
  kind: "blocks",
  rows: [
    {
      columns: [
        {
          blocks: [
            {
              id: "block-1",
              props: {
                content: {
                  content: [
                    { content: [{ text, type: "text" }], type: "paragraph" },
                  ],
                  type: "doc",
                },
              },
              type: "text",
            },
          ],
          id: "column-1",
          props: {},
          width: 100,
        },
      ],
      id: "row-1",
      props: {},
    },
  ],
  settings: {
    backgroundColor: "#ffffff",
    fontFamily: "Arial, Helvetica, sans-serif",
    width: 600,
  },
  version: 7,
});

/** Gives each file the URL its name says. */
const uploadImage = (file: File) =>
  Promise.resolve({ url: `https://cdn.example/${file.name}` });

/** Says what it was given to send, so a test can see it arrived. */
const sendTest = ({ subject }: { subject: string | undefined }) =>
  Promise.resolve(`Sent ${subject}`);

/** The Host app's Merge Tags. Each render gives a new list, as a host's often does. */
const mergeTags = () => [
  { label: "First name", name: "first_name", sample: "Ana" },
  { name: "unsubscribe_url", unsubscribe: true },
];

/** Texts in the Host app's words. Each render gives a new object, as a host's often does. */
const strings = () => ({ "topBar.undo": "Annuler" });

/** Where the Host app serves the Social Block's icons itself. */
const SOCIAL_ICONS_URL = "https://cdn.example/mail-icons/";

/** A new list each render, as a host writing it inline would give. */
const fonts = () => [
  {
    fallback: "Georgia, serif",
    name: "Fraunces",
    url: "https://fonts.googleapis.com/css2?family=Fraunces",
  },
];

/** A new list each render, as a host writing it inline would give. */
const starterEmails = () => [{ email: emailWith("Started"), name: "Letter" }];

/** A new list each render, as a host writing it inline would give. */
const savedRows = () => {
  const footer = emailWith("Footer");
  return [{ name: "Footer", row: footer.rows[0], version: footer.version }];
};

/** A newer version than this editor can read, so it's refused. */
const refusedEmail = { ...emailWith("Refused"), version: 999 };

const firstEmail = () =>
  new URLSearchParams(window.location.search).has("refused-first")
    ? refusedEmail
    : emailWith("Hello");

/** Other props the element takes, which React 18 and 19 are both to pass on. */
const elementProps = {
  "aria-busy": true,
  "aria-hidden": false,
  hidden: false,
  id: "newsletter",
  inert: false,
  role: "region",
  style: { minHeight: "123px" },
  title: "Weekly",
} as const;

/** A host that leaves out `onError`. */
const noOnError = new URLSearchParams(window.location.search).has(
  "no-on-error"
);

const v5CustomBlocks = [
  defineCustomBlock({
    defaults: { badge: "Featured" },
    description: "Host promo card",
    fields: [{ key: "badge", label: "Badge", type: "text" }],
    label: "Promo Card",
    renderHtml: (data) => `<p>${String(data.badge ?? "")}</p>`,
    type: "promo-card",
  }),
];

/** A controlled host: every change goes into state and back into `value`. */
const Host = () => {
  const [document, setDocument] = useState<EmailDocument>(firstEmail);
  const [errors, setErrors] = useState<string[]>([]);
  const [changes, setChanges] = useState(0);
  const [shown, setShown] = useState(true);
  const [hidden, setHidden] = useState(false);
  const [inert, setInert] = useState(false);
  const [withOptionalHostProps, setWithOptionalHostProps] = useState(true);
  const [keys, setKeys] = useState(0);
  const params = new URLSearchParams(window.location.search);
  const collab = params.has("collab");
  const simple = params.has("simple");
  const v5 = params.has("v5");
  const [lastPresence, setLastPresence] = useState("");
  const [allowHtmlBlock, setAllowHtmlBlock] = useState(v5);
  const [preset, setPreset] = useState<"simple" | "studio" | undefined>(
    simple ? "simple" : undefined
  );
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const attachEditor = useCallback((element: MailQuiltElement | null) => {
    (
      window as unknown as { __editorRef?: MailQuiltElement | null }
    ).__editorRef = element;
  }, []);

  return (
    <main>
      <button onClick={() => setShown((now) => !now)} type="button">
        Toggle editor
      </button>
      <button onClick={() => setHidden((now) => !now)} type="button">
        Toggle hidden
      </button>
      <button onClick={() => setInert((now) => !now)} type="button">
        Toggle inert
      </button>
      <button onClick={() => setWithOptionalHostProps(false)} type="button">
        Remove optional host props
      </button>
      <button onClick={() => setDocument(emailWith("Replaced"))} type="button">
        Replace email
      </button>
      <button onClick={() => setTheme("light")} type="button">
        Change theme
      </button>
      <button
        onClick={() =>
          setPreset((now) => (now === "simple" ? "studio" : "simple"))
        }
        type="button"
      >
        Toggle preset
      </button>
      <button onClick={() => setAllowHtmlBlock((now) => !now)} type="button">
        Toggle HTML block
      </button>
      <output data-testid="v5-exports">
        {`${BUILTIN_CUSTOM_BLOCKS.length}:${countdownBlock.type}`}
      </output>
      <output data-testid="presence-log">{lastPresence}</output>
      <output data-testid="key-count">{keys}</output>
      <output data-testid="change-count">{changes}</output>
      <output data-testid="errors">{errors.join("\n")}</output>
      <output data-testid="latest-document">{JSON.stringify(document)}</output>
      {shown && (
        <MailQuilt
          {...elementProps}
          allowHtmlBlock={v5 ? allowHtmlBlock : undefined}
          aria-label="Newsletter"
          className="host-editor"
          customBlocks={v5 ? v5CustomBlocks : undefined}
          hidden={hidden}
          inert={inert}
          onKeyDown={() => setKeys((count) => count + 1)}
          // A new function each render, so the wrapper replaces its listener.
          onChange={(next) => {
            setDocument(next);
            setChanges((count) => count + 1);
          }}
          onError={
            noOnError
              ? undefined
              : (reason) => setErrors((all) => [...all, reason])
          }
          onPresenceChange={
            collab
              ? (state) =>
                  setLastPresence(
                    `${state.mode}:${state.target.type}:${state.editing}`
                  )
              : undefined
          }
          presence={
            collab
              ? [{ color: "#2563eb", name: "React Peer", userId: "u-react" }]
              : undefined
          }
          comments={
            collab
              ? [
                  {
                    id: "rt-1",
                    messages: [
                      {
                        author: { id: "u-react", name: "React Peer" },
                        body: "Looks sharp.",
                        createdAt: "2026-04-01T12:00:00.000Z",
                        id: "rm-1",
                      },
                    ],
                    resolved: false,
                    target: { type: "email" },
                  },
                ]
              : undefined
          }
          fonts={fonts()}
          preset={preset}
          savedRows={savedRows()}
          starterEmails={starterEmails()}
          mergeTags={mergeTags()}
          ref={attachEditor}
          sendTest={sendTest}
          socialIconsUrl={SOCIAL_ICONS_URL}
          strings={strings()}
          subject="Spring roast"
          theme={theme}
          value={document}
          {...(withOptionalHostProps
            ? { sender: "Northbound", uploadImage }
            : {})}
        />
      )}
    </main>
  );
};

const callbackRefEmail = emailWith("Hello");

const describeRefCall = (element: MailQuiltElement | null) => {
  if (!element) {
    return "null";
  }
  return element.value ? "email" : "no email";
};

/** Writes down each thing its callback ref is given, and when it's cleaned up. */
const CallbackRefHost = () => {
  const [calls, setCalls] = useState<string[]>([]);
  const [shown, setShown] = useState(true);
  const record = useCallback((element: MailQuiltElement | null) => {
    setCalls((all) => [...all, describeRefCall(element)]);
    return () => setCalls((all) => [...all, "cleanup"]);
  }, []);

  return (
    <main>
      <button onClick={() => setShown((now) => !now)} type="button">
        Toggle editor
      </button>
      <output data-testid="ref-calls">{calls.join(", ")}</output>
      {shown && <MailQuilt ref={record} value={callbackRefEmail} />}
    </main>
  );
};

/** A controlled host of the Shell. */
const ShellHost = () => {
  const [document, setDocument] = useState<EmailDocument>(firstEmail);
  const [ready, setReady] = useState(false);
  const [changed, setChanged] = useState(false);
  const [withOptionalHostProps, setWithOptionalHostProps] = useState(true);
  const [keys, setKeys] = useState(0);
  // The wrapper hands over the element only after it has set `value`.
  const attach = useCallback((element: MailQuiltShellElement | null) => {
    (
      window as unknown as { __shellRef?: MailQuiltShellElement | null }
    ).__shellRef = element;
    setReady(element !== null);
  }, []);
  const params = new URLSearchParams(window.location.search);
  const studio = params.has("studio-v2");
  const simple = params.has("simple");
  const v5 = params.has("v5");
  let actions: ShellAction[] | undefined;
  let saveKey: string | undefined;
  if (changed) {
    actions = ["export-json"];
    saveKey = "react-test:other";
  } else if (params.has("only-html")) {
    actions = ["export-html"];
  } else if (params.has("no-actions")) {
    actions = [];
  }

  return (
    <main style={{ display: "grid", gridTemplateRows: "auto 700px" }}>
      <output data-testid="ready">{ready ? "yes" : "no"}</output>
      <output data-testid="key-count">{keys}</output>
      <button onClick={() => setChanged(true)} type="button">
        Change props
      </button>
      <button onClick={() => setWithOptionalHostProps(false)} type="button">
        Remove optional host props
      </button>
      <MailQuiltShell
        {...elementProps}
        actions={actions}
        allowHtmlBlock={v5 ? true : undefined}
        aria-label="Newsletter"
        blocks={studio ? ["heading", "text"] : undefined}
        chrome={studio ? "docked" : undefined}
        className="host-editor"
        customBlocks={v5 ? v5CustomBlocks : undefined}
        heading={changed ? "Renamed" : "Campaign"}
        modes={studio ? ["edit", "check"] : undefined}
        preset={simple ? "simple" : undefined}
        onChange={(next) => setDocument(next)}
        onKeyDown={() => setKeys((count) => count + 1)}
        ref={attach}
        fonts={fonts()}
        savedRows={savedRows()}
        starterEmails={starterEmails()}
        mergeTags={mergeTags()}
        sendTest={sendTest}
        saveKey={saveKey}
        socialIconsUrl={SOCIAL_ICONS_URL}
        strings={strings()}
        subject="Spring roast"
        theme="dark"
        value={document}
        {...(withOptionalHostProps
          ? {
              sender: "Northbound",
              uploadImage: (file: File) => uploadImage(file),
            }
          : {})}
      >
        {studio ? (
          <button slot="header-end" type="button">
            Publish
          </button>
        ) : undefined}
      </MailQuiltShell>
    </main>
  );
};

const hosts = { "callback-ref": CallbackRefHost, shell: ShellHost };
const params = new URLSearchParams(window.location.search);
const Chosen =
  Object.entries(hosts).find(([name]) => params.has(name))?.[1] ?? Host;

const root = window.document.querySelector("#root");
if (root) {
  // As Next's and Vite's own starters render an app while it's being built.
  createRoot(root).render(
    params.has("strict") ? (
      <StrictMode>
        <Chosen />
      </StrictMode>
    ) : (
      <Chosen />
    )
  );
}
