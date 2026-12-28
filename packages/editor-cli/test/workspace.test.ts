import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
} from "vitest";

import {
  readWorkspaceFile,
  resolveWorkspaceReadPath,
  resolveWorkspaceWritePath,
  WorkspacePathError,
  writeWorkspaceFileAtomic,
} from "../src/dev/workspace.js";

const createTempWorkspace = () => {
  const base = mkdtempSync(path.join(tmpdir(), "mailquilt-editor-cli-ws-"));
  const root = path.join(base, "workspace");
  const outside = path.join(base, "outside");
  mkdirSync(root, { recursive: true });
  mkdirSync(outside, { recursive: true });
  onTestFinished(() => {
    rmSync(base, { force: true, recursive: true });
  });
  return { outside, root };
};

describe("workspace path security", () => {
  let sharedBase = "";
  let sharedRoot = "";

  beforeAll(() => {
    sharedBase = mkdtempSync(
      path.join(tmpdir(), "mailquilt-editor-cli-ws-shared-")
    );
    sharedRoot = path.join(sharedBase, "workspace");
    mkdirSync(sharedRoot, { recursive: true });
  });

  afterAll(() => {
    if (sharedBase) {
      rmSync(sharedBase, { force: true, recursive: true });
    }
  });

  it.each([
    ["../outside/secret.json", "outside_root"],
    ["nested/../../outside/secret.json", "outside_root"],
    [".", "outside_root"],
    ["", "invalid_path"],
    ["   ", "invalid_path"],
    ["valid\0.json", "invalid_path"],
  ] as const)(
    "refuses unsafe path %j on read and write",
    async (badPath, code) => {
      await expect(
        resolveWorkspaceReadPath(sharedRoot, badPath)
      ).rejects.toMatchObject({
        code,
        name: WorkspacePathError.name,
      });
      await expect(
        resolveWorkspaceWritePath(sharedRoot, badPath)
      ).rejects.toMatchObject({
        code,
        name: WorkspacePathError.name,
      });
    }
  );

  it("refuses absolute paths outside the workspace root", async () => {
    const { outside, root } = createTempWorkspace();
    const secretFile = path.join(outside, "secret.json");
    writeFileSync(secretFile, "{}");

    await expect(
      resolveWorkspaceReadPath(root, secretFile)
    ).rejects.toMatchObject({ code: "outside_root" });
    await expect(
      resolveWorkspaceWritePath(root, secretFile)
    ).rejects.toMatchObject({ code: "outside_root" });
  });

  it("refuses symlinks pointing to files outside the workspace root", async () => {
    const { outside, root } = createTempWorkspace();
    const secretFile = path.join(outside, "secret.json");
    writeFileSync(secretFile, '{"secret":true}');
    symlinkSync(secretFile, path.join(root, "escape.json"));

    await expect(readWorkspaceFile(root, "escape.json")).rejects.toMatchObject({
      code: "outside_root",
    });
    await expect(
      writeWorkspaceFileAtomic(root, "escape.json", "{}")
    ).rejects.toMatchObject({ code: "outside_root" });
    expect(readFileSync(secretFile, "utf-8")).toBe('{"secret":true}');
  });

  it("refuses directory symlinks escaping the root even for non-existent child paths", async () => {
    const { outside, root } = createTempWorkspace();
    symlinkSync(outside, path.join(root, "linked-dir"));

    await expect(
      writeWorkspaceFileAtomic(root, "linked-dir/sub/new.json", "{}")
    ).rejects.toMatchObject({ code: "outside_root" });
  });

  it("refuses broken symlinks pointing outside the workspace root", async () => {
    const { outside, root } = createTempWorkspace();
    symlinkSync(
      path.join(outside, "does-not-exist.json"),
      path.join(root, "dangling.json")
    );

    await expect(
      resolveWorkspaceReadPath(root, "dangling.json")
    ).rejects.toMatchObject({ code: "outside_root" });
    await expect(
      writeWorkspaceFileAtomic(root, "dangling.json", "{}")
    ).rejects.toMatchObject({ code: "outside_root" });
  });

  it("reads and atomically writes files and internal symlinks inside the root", async () => {
    const { root } = createTempWorkspace();

    const written = await writeWorkspaceFileAtomic(
      root,
      "campaigns/welcome.json",
      '{"hello":"world"}\n'
    );
    expect(written.relativePath).toBe("campaigns/welcome.json");

    symlinkSync(written.absolutePath, path.join(root, "alias.json"));
    const read = await readWorkspaceFile(root, "alias.json");
    expect(read.content).toBe('{"hello":"world"}\n');
    expect(read.relativePath).toBe("campaigns/welcome.json");
  });

  it("populates inputPath on WorkspacePathError across traversal, missing, invalid, and overwrite:false collisions", async () => {
    const { root } = createTempWorkspace();
    await writeWorkspaceFileAtomic(root, "existing.json", "{}\n", {
      overwrite: false,
    });

    await expect(
      resolveWorkspaceReadPath(root, "../escape.json")
    ).rejects.toMatchObject({
      code: "outside_root",
      inputPath: "../escape.json",
    });
    await expect(
      resolveWorkspaceReadPath(root, "missing.json")
    ).rejects.toMatchObject({
      code: "not_found",
      inputPath: "missing.json",
    });
    await expect(
      writeWorkspaceFileAtomic(root, "existing.json", "{}\n", {
        overwrite: false,
      })
    ).rejects.toMatchObject({
      code: "already_exists",
      inputPath: "existing.json",
    });

    // ENOTDIR (file used as directory) and ELOOP (self-referencing symlink) map to WorkspacePathError without leaking host root paths.
    symlinkSync("loop.json", path.join(root, "loop.json"));
    const [enotdirErr, eloopErr] = await Promise.all([
      resolveWorkspaceReadPath(root, "existing.json/child.json").catch(
        (error: unknown) => error
      ),
      resolveWorkspaceReadPath(root, "loop.json").catch(
        (error: unknown) => error
      ),
    ]);
    expect({
      eloopCode:
        eloopErr instanceof WorkspacePathError ? eloopErr.code : "other",
      eloopLeaksRoot:
        eloopErr instanceof Error ? eloopErr.message.includes(root) : true,
      enotdirCode:
        enotdirErr instanceof WorkspacePathError ? enotdirErr.code : "other",
      enotdirLeaksRoot:
        enotdirErr instanceof Error ? enotdirErr.message.includes(root) : true,
    }).toStrictEqual({
      eloopCode: "outside_root",
      eloopLeaksRoot: false,
      enotdirCode: "not_found",
      enotdirLeaksRoot: false,
    });
  });
});
