import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { setTimeout } from "node:timers/promises";

import { verifyInstalledPackages, workspaceFor } from "./prepare.ts";
import { createRunner, groupRuns } from "./run.ts";

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
  } catch {
    return false;
  }
  if (process.platform === "linux") {
    try {
      const stat = readFileSync(`/proc/${pid}/stat`, "utf-8");
      const endOfName = stat.lastIndexOf(")");
      const state =
        endOfName === -1 ? undefined : stat.slice(endOfName + 2).split(" ")[0];
      if (state === "Z" || state === "X" || state === "x") {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
};

const waitUntilFreshDir = async (parentDir: string, timeoutMs = 15_000) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const match = readdirSync(parentDir).find((entry) =>
      entry.startsWith("mailquilt-install-checks-")
    );
    if (match) {
      return path.join(parentDir, match);
    }
    // oxlint-disable-next-line no-await-in-loop -- Polls for run.ts fresh-projects folder creation.
    await setTimeout(50);
  }
  throw new Error(
    `Timed out waiting for fresh-projects folder in ${parentDir}`
  );
};

const waitUntilFile = async (file: string, timeoutMs = 3000) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const text = readFileSync(file, "utf-8").trim();
      if (text) {
        return text;
      }
    } catch {
      // Child has not written the marker file yet.
    }
    // oxlint-disable-next-line no-await-in-loop -- Polls for subprocess startup marker.
    await setTimeout(25);
  }
  throw new Error(`Timed out waiting for ${file}`);
};

describe("workspaceFor", () => {
  it("escapes Windows backslashes and quotes in YAML overrides", () => {
    const windowsPath = String.raw`C:\Users\runner\AppData\Local\Temp\mailquilt-core-0.3.0.tgz`;
    const yaml = workspaceFor(
      "angular",
      { "@mailquilt/core": windowsPath },
      "7.0.2"
    );
    const match = /^\s+"@mailquilt\/core":\s+(?<value>".*")$/mu.exec(yaml);
    assert.ok(
      match?.groups?.value,
      `Expected quoted override line in:\n${yaml}`
    );
    assert.equal(JSON.parse(match.groups.value), `file:${windowsPath}`);
    assert.ok(yaml.includes('"@parcel/watcher": false'));
  });
});

describe("verifyInstalledPackages", () => {
  it("rejects direct core or renderer dependencies in editor-only frameworks", () => {
    const dir = "/tmp/vue-check";
    const packed = {
      "@mailquilt/core": "/tmp/tarballs/core.tgz",
      "@mailquilt/editor": "/tmp/tarballs/editor.tgz",
      "@mailquilt/renderer": "/tmp/tarballs/renderer.tgz",
    };
    const listed = [
      {
        dependencies: {
          "@mailquilt/core": { resolved: "file:/tmp/tarballs/core.tgz" },
          "@mailquilt/editor": {
            dependencies: {
              "@mailquilt/core": { resolved: "file:/tmp/tarballs/core.tgz" },
              "@mailquilt/renderer": {
                resolved: "file:/tmp/tarballs/renderer.tgz",
              },
            },
            resolved: "file:/tmp/tarballs/editor.tgz",
          },
        },
      },
    ];
    assert.throws(
      () => verifyInstalledPackages(listed, dir, "vue", packed),
      /must not list @mailquilt\/core directly/u
    );
  });

  it("accepts transitive core and renderer under @mailquilt/editor", () => {
    const dir = "/tmp/vue-check";
    const packed = {
      "@mailquilt/core": "/tmp/tarballs/core.tgz",
      "@mailquilt/editor": "/tmp/tarballs/editor.tgz",
      "@mailquilt/renderer": "/tmp/tarballs/renderer.tgz",
    };
    const listed = [
      {
        dependencies: {
          "@mailquilt/editor": {
            dependencies: {
              "@mailquilt/core": { resolved: "file:/tmp/tarballs/core.tgz" },
              "@mailquilt/renderer": {
                resolved: "file:/tmp/tarballs/renderer.tgz",
              },
            },
            resolved: "file:/tmp/tarballs/editor.tgz",
          },
        },
      },
    ];
    assert.doesNotThrow(() =>
      verifyInstalledPackages(listed, dir, "vue", packed)
    );
  });

  it("rejects empty dependency lists and lists without @mailquilt/* packages for all projects", () => {
    const dir = "/tmp/cdn-check";
    const packed = {
      "@mailquilt/editor": "/tmp/tarballs/editor.tgz",
    };

    assert.throws(
      () => verifyInstalledPackages([], dir, "cdn", packed),
      /empty pnpm dependency list/u
    );
    assert.throws(
      () =>
        verifyInstalledPackages(
          [
            {
              dependencies: {
                lit: {
                  resolved: "https://registry.npmjs.org/lit/-/lit-3.0.0.tgz",
                },
              },
            },
          ],
          dir,
          "cdn",
          packed
        ),
      /installed no @mailquilt\/\* packages/u
    );
  });
});

describe("createRunner signal shutdown", () => {
  const activeFixtures = new Set<{
    pending: () => Promise<number> | undefined;
    stop: () => void;
  }>();
  let stoppingFixtures = false;

  const stopActiveFixtures = async () => {
    if (stoppingFixtures) {
      return;
    }
    stoppingFixtures = true;
    const pendingRuns: Promise<unknown>[] = [];
    for (const fixture of activeFixtures) {
      fixture.stop();
      const pending = fixture.pending();
      if (pending) {
        pendingRuns.push(pending.catch(() => false));
      }
    }
    await Promise.allSettled(pendingRuns);
    process.exit(1);
  };

  const handleTestSignal = () => {
    stopActiveFixtures().catch(() => process.exit(1));
  };

  before(() => {
    for (const signal of ["SIGHUP", "SIGINT", "SIGTERM"] as const) {
      process.on(signal, handleTestSignal);
    }
  });

  after(() => {
    for (const signal of ["SIGHUP", "SIGINT", "SIGTERM"] as const) {
      process.off(signal, handleTestSignal);
    }
  });

  it("preserves normal exit codes and spawn errors", async () => {
    const runner = createRunner({
      sigintTimeoutMs: 200,
      sigkillTimeoutMs: 200,
    });
    assert.equal(
      await runner.run(process.execPath, ["-e", "process.exit(3)"]),
      3
    );
    await assert.rejects(
      () => runner.run("mailquilt-nonexistent-binary-for-test", []),
      (error: NodeJS.ErrnoException) => error.code === "ENOENT"
    );
  });

  it("exits promptly without timeout when stop() fires before a spawn error", async () => {
    const runner = createRunner({
      sigintTimeoutMs: 2000,
      sigkillTimeoutMs: 1000,
    });
    const started = Date.now();
    const pending = runner.run("mailquilt-nonexistent-binary-for-test", []);
    runner.stop();
    const code = await pending;
    assert.equal(code, 1);
    assert.ok(
      Date.now() - started < 500,
      `Expected prompt exit on spawn error after stop(), took ${Date.now() - started}ms`
    );
  });

  it("stops a cooperative child on SIGINT without waiting for the timeout", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "mq-run-coop-"));
    const runner = createRunner({
      sigintTimeoutMs: 5000,
      sigkillTimeoutMs: 1000,
    });
    let pending: Promise<number> | undefined;
    const fixture = { pending: () => pending, stop: runner.stop };
    activeFixtures.add(fixture);
    try {
      const readyFile = path.join(dir, "ready");
      const script = `
        const fs = require("node:fs");
        process.on("SIGINT", () => process.exit(0));
        fs.writeFileSync(${JSON.stringify(readyFile)}, String(process.pid));
        setInterval(() => {}, 1000);
      `;
      pending = runner.run(process.execPath, ["-e", script]);
      const pid = Number(await waitUntilFile(readyFile));
      const started = Date.now();
      runner.stop();
      const code = await pending;
      assert.equal(code, 1);
      assert.ok(Date.now() - started < 2000);
      assert.equal(groupRuns(pid), false);
      assert.equal(await runner.run(process.execPath, ["-e", ""]), 1);
    } finally {
      runner.stop();
      await pending?.catch(() => false);
      activeFixtures.delete(fixture);
      rmSync(dir, { force: true, recursive: true });
    }
  });

  it("escalates to SIGKILL when a child ignores SIGINT and does not reset deadline", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "mq-run-leader-"));
    const runner = createRunner({
      sigintTimeoutMs: 150,
      sigkillTimeoutMs: 500,
    });
    let pending: Promise<number> | undefined;
    const fixture = { pending: () => pending, stop: runner.stop };
    activeFixtures.add(fixture);
    try {
      const readyFile = path.join(dir, "ready");
      const script = `
        const fs = require("node:fs");
        process.on("SIGINT", () => {});
        fs.writeFileSync(${JSON.stringify(readyFile)}, String(process.pid));
        setInterval(() => {}, 1000);
      `;
      pending = runner.run(process.execPath, ["-e", script]);
      const pid = Number(await waitUntilFile(readyFile));
      runner.stop();
      await setTimeout(100);
      // Repeated signal must not reset the 150ms SIGINT deadline.
      runner.stop();
      const code = await pending;
      assert.equal(code, 1);
      assert.equal(isAlive(pid), false);
      assert.equal(groupRuns(pid), false);
    } finally {
      runner.stop();
      await pending?.catch(() => false);
      activeFixtures.delete(fixture);
      rmSync(dir, { force: true, recursive: true });
    }
  });

  it("escalates to SIGKILL when a grandchild ignores SIGINT after the leader exits", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "mq-run-grandchild-"));
    const runner = createRunner({
      sigintTimeoutMs: 150,
      sigkillTimeoutMs: 500,
    });
    let pending: Promise<number> | undefined;
    const fixture = { pending: () => pending, stop: runner.stop };
    activeFixtures.add(fixture);
    try {
      const grandchildFile = path.join(dir, "grandchild");
      const grandchildScript = `
        const fs = require("node:fs");
        process.on("SIGINT", () => {});
        fs.writeFileSync(${JSON.stringify(grandchildFile)}, String(process.pid));
        setInterval(() => {}, 1000);
      `;
      const leaderScript = `
        const { spawn } = require("node:child_process");
        spawn(process.execPath, ["-e", ${JSON.stringify(grandchildScript)}], { stdio: "ignore" });
        process.on("SIGINT", () => process.exit(0));
        setInterval(() => {}, 1000);
      `;
      pending = runner.run(process.execPath, ["-e", leaderScript]);
      const grandchildPid = Number(await waitUntilFile(grandchildFile));
      runner.stop();
      const code = await pending;
      assert.equal(code, 1);
      assert.equal(isAlive(grandchildPid), false);
    } finally {
      runner.stop();
      await pending?.catch(() => false);
      activeFixtures.delete(fixture);
      rmSync(dir, { force: true, recursive: true });
    }
  });

  it("cleans up the fresh-projects folder when run.ts receives SIGTERM", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "mq-run-cli-"));
    writeFileSync(path.join(dir, "keep"), "");
    const childEnv: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_DISABLE_COMPILE_CACHE: "1",
      TMPDIR: dir,
    };
    delete childEnv.NODE_COMPILE_CACHE;
    const child = spawn(
      process.execPath,
      [path.join(import.meta.dirname, "run.ts")],
      {
        cwd: import.meta.dirname,
        env: childEnv,
        stdio: "ignore",
      }
    );
    try {
      const freshDir = await waitUntilFreshDir(dir);
      writeFileSync(path.join(freshDir, "sentinel"), "created");
      child.kill("SIGTERM");
      const [code] = await once(child, "exit");
      assert.equal(code, 1);
      assert.equal(existsSync(freshDir), false);
      assert.deepEqual(
        readdirSync(dir).filter((entry) => entry !== "node-compile-cache"),
        ["keep"]
      );
    } finally {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill("SIGKILL");
        await once(child, "exit").catch(() => false);
      }
      rmSync(dir, { force: true, recursive: true });
    }
  });
});
