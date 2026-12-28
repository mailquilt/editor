import { describe, expect, it } from "vitest";

import { minifyDevHtmlTemplate } from "../build-plugins.ts";

describe(minifyDevHtmlTemplate, () => {
  it("compacts CSS, HTML indentation, and script comments while keeping interpolations and script statements intact", () => {
    const input = `<!doctype html>
<html lang="en">
  <head>
    <style>
      .box {
        font-family: "Segoe UI", sans-serif;
        width: calc(100% - 8px);
      }
    </style>
  </head>
  <body>
    <span title="\${safeRoot}">Folder: <code>\${safeRoot}</code></span>
    <script type="module">
      // Comment line removed.
      const a = 1;
      const b = 2;
      const dollar = "$& $$";
    </script>
  </body>
</html>
`;

    const output = minifyDevHtmlTemplate(input);

    expect(output).toContain(
      '<style>.box{font-family:"Segoe UI",sans-serif;width:calc(100% - 8px)}</style>'
    );
    const placeholder = `$${"{safeRoot}"}`;
    expect(output).toContain(
      `<span title="${placeholder}">Folder: <code>${placeholder}</code></span>`
    );
    expect(output).toContain(
      '<script type="module">const a = 1;\nconst b = 2;\nconst dollar = "$& $$";</script>'
    );
    expect(output).not.toContain("// Comment line removed.");
  });
});
