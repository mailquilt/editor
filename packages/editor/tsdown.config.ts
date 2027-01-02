import { defineConfig } from "tsdown";
import type { Rolldown } from "tsdown";

import {
  bundlerEntryBridgePlugin,
  compactLocalesPlugin,
  isEagerEditorModule,
  manglePrivateCssVarsPlugin,
  minifyLitTemplatesPlugin,
  MQ_CDN_ENTRY_VIRTUAL_ID,
  sharedCdnCorePlugin,
} from "./build-plugins.ts";
import { writeEditorManifests } from "./custom-elements-manifest.ts";
import {
  collectThirdPartyLicenses,
  formatThirdPartyLicenses,
} from "./licenses.ts";

/** Minifying drops most license notices, which the bundled packages require. */
const thirdPartyLicenses: Rolldown.Plugin = {
  generateBundle(_options, bundle) {
    const moduleIds = Object.values(bundle).flatMap((file) =>
      file.type === "chunk" ? file.moduleIds : []
    );
    const licenses = collectThirdPartyLicenses(moduleIds);
    const source = formatThirdPartyLicenses(licenses);
    this.emitFile({
      fileName: "THIRD-PARTY-LICENSES.txt",
      source,
      type: "asset",
    });
  },
  name: "third-party-licenses",
};

export default defineConfig([
  {
    dts: { sourcemap: false },
    // The texts, locales and framework type helpers are entries of their own,
    // which define no elements, so a server can read them. The main JS entry
    // imports bare dependencies and boots `dist/cdn/_editor.js` so editor code
    // is never emitted twice while dependencies stay bare for bundlers.
    entry: {
      index: "src/index.ts",
      "locales/ar": "src/locales/ar.ts",
      "locales/de": "src/locales/de.ts",
      "locales/en": "src/locales/en.ts",
      "locales/es": "src/locales/es.ts",
      "locales/fr": "src/locales/fr.ts",
      "locales/he": "src/locales/he.ts",
      "locales/index": "src/locales/index.ts",
      "locales/it": "src/locales/it.ts",
      "locales/ja": "src/locales/ja.ts",
      "locales/ko": "src/locales/ko.ts",
      "locales/nl": "src/locales/nl.ts",
      "locales/pl": "src/locales/pl.ts",
      "locales/pt-br": "src/locales/pt-br.ts",
      "locales/sv": "src/locales/sv.ts",
      "locales/tr": "src/locales/tr.ts",
      "locales/zh-cn": "src/locales/zh-cn.ts",
      "locales/zh-tw": "src/locales/zh-tw.ts",
      prosemirror: "src/prosemirror.ts",
      react: "src/react.ts",
      strings: "src/strings.ts",
      svelte: "src/svelte.ts",
      vue: "src/vue.ts",
    },
    hooks: {
      "build:done": () =>
        writeEditorManifests(new URL("dist/", import.meta.url)),
    },
    minify: true,
    platform: "browser",
    plugins: [
      bundlerEntryBridgePlugin(import.meta.dirname),
      compactLocalesPlugin(import.meta.dirname),
    ],
    sourcemap: false,
    // The target @repo/typescript-config states.
    target: "es2023",
  },
  // Shared zero-bare-import editor core (`_editor.js` + lazy chunks) plus the
  // bundled CDN entry (`index.js`) for pages with no bundler. Everything CDN
  // needs stays inside `dist/cdn/`.
  {
    banner: {
      js: "/*! Part of @mailquilt/editor's CDN build. The licenses of the packages bundled in it are in THIRD-PARTY-LICENSES.txt, beside this file. */",
    },
    deps: { alwaysBundle: /./u },
    dts: false,
    entry: {
      _editor: "src/index.ts",
      index: MQ_CDN_ENTRY_VIRTUAL_ID,
    },
    minify: true,
    outDir: "dist/cdn",
    outputOptions: {
      codeSplitting: {
        groups: [
          {
            name: "_editor",
            test: (id) => isEagerEditorModule(import.meta.dirname, id),
          },
        ],
      },
    },
    platform: "browser",
    plugins: [
      sharedCdnCorePlugin(import.meta.dirname),
      manglePrivateCssVarsPlugin(import.meta.dirname),
      minifyLitTemplatesPlugin(),
      thirdPartyLicenses,
    ],
    sourcemap: false,
    target: "es2023",
  },
]);
