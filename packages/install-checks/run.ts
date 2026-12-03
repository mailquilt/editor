// Prepares the fresh projects in this run's own folder, runs the checks there
// on ports of its own, and removes the folder. Arguments go to `playwright test`.
import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { once } from "node:events";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { setTimeout } from "node:timers/promises";

import {
  freshProjectDir,
  freshProjectsDir,
  portsVariable,
  projectNames,
} from "./fresh-projects.ts";
import type { Ports } from "./ports.ts";

/** The CDN build's URL in the quick start, served from this machine instead. */
const cdnBuildUrl =
  /https:\/\/cdn\.jsdelivr\.net\/npm\/@mailquilt\/editor@[^/]+\//gu;

/** Ports nothing else is using now, each different. */
const freePorts = async (count: number) => {
  const servers = Array.from({ length: count }, () => createServer().listen(0));
  await Promise.all(servers.map((server) => once(server, "listening")));
  const ports = servers.map((server) => (server.address() as AddressInfo).port);
  await Promise.all(
    servers.map((server) => {
      server.close();
      return once(server, "close");
    })
  );
  return ports;
};

/** Points the CDN quick start at the CDN build this run serves. */
const serveCdnBuildAt = (port: number) => {
  const page = path.join(freshProjectDir("cdn"), "index.html");
  const html = readFileSync(page, "utf-8");
  const localHtml = html.replaceAll(cdnBuildUrl, `http://localhost:${port}/`);
  // Otherwise the check would pass without loading what the quick start shows.
  if (localHtml === html) {
    throw new Error(`The CDN quick start doesn't load ${cdnBuildUrl}`);
  }
  writeFileSync(page, localHtml);
};

const SIGINT_TIMEOUT_MS = 5000;
const SIGKILL_TIMEOUT_MS = 1000;
const POLL_INTERVAL_MS = 50;

const isMissingProcessError = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "ESRCH";

const isDeadLinuxState = (state: string) =>
  state === "Z" || state === "X" || state === "x";

const parseLinuxProcStat = (stat: string) => {
  const endOfName = stat.lastIndexOf(")");
  if (endOfName === -1) {
    return;
  }
  const [state, , pgrpText] = stat.slice(endOfName + 2).split(" ");
  const pgrp = Number(pgrpText);
  if (!state || Number.isNaN(pgrp)) {
    return;
  }
  return { pgrp, state };
};

/**
 * In Linux containers without a reaping PID 1, a killed orphan stays in its
 * process group as a zombie (`Z`), and `kill(-pgid, 0)` still reports it alive.
 */
const linuxGroupHasLiveProcess = (pgid: number) => {
  let entries: string[];
  try {
    entries = readdirSync("/proc");
  } catch {
    return true;
  }
  for (const entry of entries) {
    if (!/^\d+$/u.test(entry)) {
      continue;
    }
    try {
      const parsed = parseLinuxProcStat(
        readFileSync(`/proc/${entry}/stat`, "utf-8")
      );
      if (parsed && parsed.pgrp === pgid && !isDeadLinuxState(parsed.state)) {
        return true;
      }
    } catch {
      // Process exited while scanning /proc.
    }
  }
  return false;
};

/** Whether any process the command started is still running. */
export const groupRuns = (pid: number) => {
  try {
    process.kill(-pid, 0);
  } catch (error) {
    if (!isMissingProcessError(error)) {
      console.error(`Failed to check process group ${pid}:`, error);
    }
    return false;
  }
  return process.platform === "linux" ? linuxGroupHasLiveProcess(pid) : true;
};

const signalGroup = (pid: number, signal: NodeJS.Signals) => {
  try {
    process.kill(-pid, signal);
  } catch (error) {
    if (!isMissingProcessError(error)) {
      console.error(`Failed to send ${signal} to process group ${pid}:`, error);
    }
  }
};

const waitForGroupExit = async (
  pid: number | undefined,
  hasExited: () => boolean,
  timeoutMs: number
) => {
  const deadline = Date.now() + timeoutMs;
  const stillRunning = () =>
    !hasExited() || (pid !== undefined && groupRuns(pid));
  while (stillRunning()) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      return false;
    }
    // oxlint-disable-next-line no-await-in-loop -- Bounded poll for process group exit.
    await setTimeout(Math.min(POLL_INTERVAL_MS, remaining));
  }
  return true;
};

export interface RunnerOptions {
  sigintTimeoutMs?: number;
  sigkillTimeoutMs?: number;
}

export const createRunner = ({
  sigintTimeoutMs = SIGINT_TIMEOUT_MS,
  sigkillTimeoutMs = SIGKILL_TIMEOUT_MS,
}: RunnerOptions = {}) => {
  const signals = new EventTarget();
  let active: ChildProcess | undefined;
  let stopped = false;
  let signaled = false;

  // Each command runs in a session of its own, so a signal sent only to this
  // process, as CI sends one, reaches it and every command it started. Ctrl+C
  // and closing the terminal reach only this process too, so each is sent once.
  const stop = () => {
    stopped = true;
    if (signaled) {
      return;
    }
    signaled = true;
    signals.dispatchEvent(new Event("interrupt"));
    if (active?.pid === undefined) {
      return;
    }
    // As Ctrl+C does. Playwright stops its web servers for SIGINT, and leaves
    // them running for SIGTERM.
    signalGroup(active.pid, "SIGINT");
  };

  /** Runs a command until it exits, and gives its exit code, or 1 if it was stopped. */
  const run = async (
    command: string,
    args: string[],
    env?: NodeJS.ProcessEnv
  ) => {
    if (stopped) {
      return 1;
    }
    const child = spawn(command, args, {
      detached: true,
      env: env ? { ...process.env, ...env } : process.env,
      stdio: "inherit",
    });
    active = child;
    let exited = false;
    let exitCode: number | null = null;
    const ac = new AbortController();
    const interruptPromise = once(signals, "interrupt", {
      signal: ac.signal,
    }).then(() => "interrupted" as const);
    interruptPromise.catch(() => false);
    const exitPromise = once(child, "exit").then(([code]) => {
      exited = true;
      exitCode = code;
      return "exited" as const;
    });
    // Avoid an unhandled rejection if the child errors after shutdown began.
    exitPromise.catch(() => false);

    try {
      const outcome = await Promise.race([exitPromise, interruptPromise]);
      if (outcome === "exited" && !stopped) {
        return exitCode ?? 1;
      }

      const { pid } = child;
      const exitedOnSigint = await waitForGroupExit(
        pid,
        () => exited,
        sigintTimeoutMs
      );
      if (!exitedOnSigint) {
        if (pid !== undefined) {
          signalGroup(pid, "SIGKILL");
        }
        const exitedOnSigkill = await waitForGroupExit(
          pid,
          () => exited,
          sigkillTimeoutMs
        );
        if (!exitedOnSigkill) {
          console.error(
            `Timed out waiting for process group ${pid ?? "unknown"} to exit after SIGKILL.`
          );
          child.unref();
        }
      }
      return 1;
    } finally {
      ac.abort();
      active = undefined;
    }
  };

  return { run, stop };
};

const main = async () => {
  const { run, stop } = createRunner();
  for (const signal of ["SIGHUP", "SIGINT", "SIGTERM"] as const) {
    process.on(signal, stop);
  }

  try {
    process.exitCode = await run(
      process.execPath,
      ["--test", path.join(import.meta.dirname, "runner.test.ts")],
      { MAILQUILT_INSTALL_CHECKS_IN_RUN: "1" }
    );
    if (process.exitCode === 0) {
      process.exitCode = await run(process.execPath, [
        path.join(import.meta.dirname, "prepare.ts"),
      ]);
    }
    if (process.exitCode === 0) {
      // Picked once the projects are built, just before the servers start, so
      // another run can't be given the same ports in between.
      const [cdnPort = 0, ...ports] = await freePorts(projectNames.length + 1);
      const picked: Ports = {
        cdnPort,
        freshProjects: Object.fromEntries(
          projectNames.map((name, index) => [name, { port: ports[index] }])
        ) as Ports["freshProjects"],
      };
      process.env[portsVariable] = JSON.stringify(picked);
      serveCdnBuildAt(cdnPort);

      process.exitCode = await run("playwright", [
        "test",
        ...process.argv.slice(2),
      ]);
    }
  } finally {
    for (const signal of ["SIGHUP", "SIGINT", "SIGTERM"] as const) {
      process.off(signal, stop);
    }
    rmSync(freshProjectsDir, { force: true, recursive: true });
  }
};

if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) {
  await main();
}
