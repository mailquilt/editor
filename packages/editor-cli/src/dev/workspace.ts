import { randomBytes } from "node:crypto";
import { realpathSync } from "node:fs";
import {
  link,
  lstat,
  mkdir,
  readFile,
  realpath,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

/** Machine-readable reason codes thrown by {@link WorkspacePathError}. */
export type WorkspacePathErrorCode =
  | "already_exists"
  | "invalid_path"
  | "not_a_file"
  | "not_found"
  | "outside_root";

/** Error thrown when a workspace file operation violates root confinement or fails path checks. */
export class WorkspacePathError extends Error {
  readonly code: WorkspacePathErrorCode;
  readonly inputPath?: string | undefined;

  constructor(
    code: WorkspacePathErrorCode,
    message: string,
    options?: ErrorOptions & { readonly inputPath?: string | undefined }
  ) {
    super(
      message,
      options?.cause === undefined ? undefined : { cause: options.cause }
    );
    this.name = "WorkspacePathError";
    this.code = code;
    if (options?.inputPath !== undefined) {
      this.inputPath = options.inputPath;
    }
  }
}

export interface ResolvedWorkspacePath {
  /** Absolute, symlink-verified path on disk. */
  readonly absolutePath: string;
  /** Normalized POSIX-style path relative to the workspace root. */
  readonly relativePath: string;
}

const isErrnoException = (error: unknown): error is NodeJS.ErrnoException =>
  typeof error === "object" && error !== null && "code" in error;

/**
 * Resolves the workspace root directory to a canonical realpath when it exists,
 * or resolves its deepest existing ancestor when the directory is not yet created.
 */
export const canonicalizeRoot = (root: string): string => {
  const absolute = path.resolve(root);
  try {
    return realpathSync(absolute);
  } catch (error) {
    if (!isErrnoException(error) || error.code !== "ENOENT") {
      throw error;
    }
  }
  const missing: string[] = [];
  let cursor = absolute;
  while (true) {
    const parent = path.dirname(cursor);
    if (parent === cursor) {
      return absolute;
    }
    missing.unshift(path.basename(cursor));
    cursor = parent;
    try {
      return path.join(realpathSync(cursor), ...missing);
    } catch (error) {
      if (!isErrnoException(error) || error.code !== "ENOENT") {
        throw error;
      }
    }
  }
};

/** Returns true when `target` is strictly inside `root` (never equal to `root`). */
const isStrictlyInsideRoot = (root: string, target: string): boolean => {
  const relative = path.relative(root, target);
  return (
    relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
};

/** Returns true when `target` is equal to or inside `root`. */
const isWithinRoot = (root: string, target: string): boolean => {
  const relative = path.relative(root, target);
  return (
    relative === "" ||
    (relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative))
  );
};

const toPosixRelative = (root: string, target: string): string =>
  path.relative(root, target).split(path.sep).join("/");

const validateCandidate = (
  canonicalRoot: string,
  inputPath: string
): { candidate: string; lexicalRelative: string } => {
  if (typeof inputPath !== "string" || inputPath.trim() === "") {
    throw new WorkspacePathError(
      "invalid_path",
      "Path must be a non-empty string.",
      { inputPath: typeof inputPath === "string" ? inputPath : "" }
    );
  }
  if (inputPath.includes("\0")) {
    throw new WorkspacePathError(
      "invalid_path",
      "Path must not contain null bytes.",
      { inputPath }
    );
  }
  const candidate = path.resolve(canonicalRoot, inputPath);
  if (!isStrictlyInsideRoot(canonicalRoot, candidate)) {
    throw new WorkspacePathError(
      "outside_root",
      `Path "${inputPath}" escapes the workspace root.`,
      { inputPath }
    );
  }
  return {
    candidate,
    lexicalRelative: path.relative(canonicalRoot, candidate),
  };
};

/**
 * Resolves an existing file inside `root`, rejecting `..` traversal, absolute
 * paths outside `root`, directories, and symlinks pointing outside `root`.
 */
export const resolveWorkspaceReadPath = async (
  root: string,
  inputPath: string
): Promise<ResolvedWorkspacePath> => {
  const canonicalRoot = canonicalizeRoot(root);
  const { candidate } = validateCandidate(canonicalRoot, inputPath);

  let realTarget: string;
  try {
    realTarget = await realpath(candidate);
  } catch (error) {
    if (isErrnoException(error) && error.code === "ELOOP") {
      throw new WorkspacePathError(
        "outside_root",
        `Symlink "${inputPath}" cannot be resolved inside the workspace root.`,
        { inputPath }
      );
    }
    if (isErrnoException(error) && error.code === "ENOTDIR") {
      throw new WorkspacePathError(
        "not_found",
        `File "${inputPath}" was not found.`,
        { inputPath }
      );
    }
    if (isErrnoException(error) && error.code === "ENOENT") {
      // Distinguish a broken symlink escaping root from a missing file.
      try {
        const linkStat = await lstat(candidate);
        if (linkStat.isSymbolicLink()) {
          throw new WorkspacePathError(
            "outside_root",
            `Symlink "${inputPath}" cannot be resolved inside the workspace root.`,
            { inputPath }
          );
        }
      } catch (lstatError) {
        if (lstatError instanceof WorkspacePathError) {
          throw lstatError;
        }
      }
      throw new WorkspacePathError(
        "not_found",
        `File "${inputPath}" was not found.`,
        { inputPath }
      );
    }
    throw error;
  }

  if (!isStrictlyInsideRoot(canonicalRoot, realTarget)) {
    throw new WorkspacePathError(
      "outside_root",
      `Path "${inputPath}" resolves outside the workspace root.`,
      { inputPath }
    );
  }

  const targetStat = await lstat(realTarget);
  if (!targetStat.isFile()) {
    throw new WorkspacePathError(
      "not_a_file",
      `Path "${inputPath}" is not a regular file.`,
      { inputPath }
    );
  }

  return {
    absolutePath: realTarget,
    relativePath: toPosixRelative(canonicalRoot, realTarget),
  };
};

const handleMissingWriteSegment = (
  error: unknown,
  canonicalRoot: string,
  inputPath: string,
  current: string,
  segments: readonly string[],
  index: number
): ResolvedWorkspacePath => {
  if (isErrnoException(error) && error.code === "ELOOP") {
    throw new WorkspacePathError(
      "outside_root",
      `Symlink "${inputPath}" cannot be resolved inside the workspace root.`,
      { inputPath }
    );
  }
  if (isErrnoException(error) && error.code === "ENOTDIR") {
    throw new WorkspacePathError(
      "invalid_path",
      `Parent of "${inputPath}" is not a directory.`,
      { inputPath }
    );
  }
  if (isErrnoException(error) && error.code === "ENOENT") {
    // From this component onward nothing exists on disk yet, so no
    // symlink can redirect outside `current`.
    const finalPath = path.join(current, ...segments.slice(index));
    if (!isStrictlyInsideRoot(canonicalRoot, finalPath)) {
      throw new WorkspacePathError(
        "outside_root",
        `Path "${inputPath}" escapes the workspace root.`,
        { inputPath }
      );
    }
    return {
      absolutePath: finalPath,
      relativePath: toPosixRelative(canonicalRoot, finalPath),
    };
  }
  throw error;
};

const resolveWriteSegment = async (
  canonicalRoot: string,
  inputPath: string,
  current: string,
  segments: readonly string[],
  index: number
): Promise<ResolvedWorkspacePath> => {
  if (index >= segments.length) {
    if (!isStrictlyInsideRoot(canonicalRoot, current)) {
      throw new WorkspacePathError(
        "outside_root",
        `Path "${inputPath}" resolves outside the workspace root.`,
        { inputPath }
      );
    }
    return {
      absolutePath: current,
      relativePath: toPosixRelative(canonicalRoot, current),
    };
  }

  const segment = segments[index];
  if (!segment) {
    return await resolveWriteSegment(
      canonicalRoot,
      inputPath,
      current,
      segments,
      index + 1
    );
  }

  const next = path.join(current, segment);
  const isLast = index === segments.length - 1;

  let entryStat: Awaited<ReturnType<typeof lstat>>;
  try {
    entryStat = await lstat(next);
  } catch (error) {
    return handleMissingWriteSegment(
      error,
      canonicalRoot,
      inputPath,
      current,
      segments,
      index
    );
  }

  if (entryStat.isSymbolicLink()) {
    let realNext: string;
    try {
      realNext = await realpath(next);
    } catch {
      throw new WorkspacePathError(
        "outside_root",
        `Symlink "${inputPath}" cannot be resolved inside the workspace root.`,
        { inputPath }
      );
    }
    if (!isWithinRoot(canonicalRoot, realNext)) {
      throw new WorkspacePathError(
        "outside_root",
        `Path "${inputPath}" traverses a symlink outside the workspace root.`,
        { inputPath }
      );
    }
    if (isLast && !isStrictlyInsideRoot(canonicalRoot, realNext)) {
      throw new WorkspacePathError(
        "outside_root",
        `Path "${inputPath}" resolves outside the workspace root.`,
        { inputPath }
      );
    }
    const resolvedStat = await lstat(realNext);
    if (isLast && resolvedStat.isDirectory()) {
      throw new WorkspacePathError(
        "not_a_file",
        `Path "${inputPath}" is a directory.`,
        { inputPath }
      );
    }
    if (!isLast && !resolvedStat.isDirectory()) {
      throw new WorkspacePathError(
        "invalid_path",
        `Parent of "${inputPath}" is not a directory.`,
        { inputPath }
      );
    }
    return await resolveWriteSegment(
      canonicalRoot,
      inputPath,
      realNext,
      segments,
      index + 1
    );
  }

  if (isLast) {
    if (entryStat.isDirectory()) {
      throw new WorkspacePathError(
        "not_a_file",
        `Path "${inputPath}" is a directory.`,
        { inputPath }
      );
    }
    return await resolveWriteSegment(
      canonicalRoot,
      inputPath,
      next,
      segments,
      index + 1
    );
  }

  if (!entryStat.isDirectory()) {
    throw new WorkspacePathError(
      "invalid_path",
      `Parent of "${inputPath}" is not a directory.`,
      { inputPath }
    );
  }
  return await resolveWriteSegment(
    canonicalRoot,
    inputPath,
    next,
    segments,
    index + 1
  );
};

/**
 * Resolves a target file path for writing inside `root`. Walks every existing
 * path component from `root` downward to verify that neither an ancestor
 * directory symlink nor the target symlink escapes `root`.
 */
export const resolveWorkspaceWritePath = async (
  root: string,
  inputPath: string
): Promise<ResolvedWorkspacePath> => {
  const canonicalRoot = canonicalizeRoot(root);
  const { lexicalRelative } = validateCandidate(canonicalRoot, inputPath);
  const segments = lexicalRelative.split(path.sep);
  return await resolveWriteSegment(
    canonicalRoot,
    inputPath,
    canonicalRoot,
    segments,
    0
  );
};

/** Reads a UTF-8 file strictly inside `root`. */
export const readWorkspaceFile = async (
  root: string,
  inputPath: string
): Promise<ResolvedWorkspacePath & { content: string }> => {
  const resolved = await resolveWorkspaceReadPath(root, inputPath);
  const content = await readFile(resolved.absolutePath, "utf-8");
  return { ...resolved, content };
};

/**
 * Atomically writes UTF-8 content to a file strictly inside `root` by writing
 * to a sibling temporary file and renaming it into place.
 */
export const writeWorkspaceFileAtomic = async (
  root: string,
  inputPath: string,
  content: string,
  options: { overwrite?: boolean } = {}
): Promise<ResolvedWorkspacePath> => {
  const { overwrite = true } = options;
  const resolved = await resolveWorkspaceWritePath(root, inputPath);

  if (!overwrite) {
    try {
      await lstat(resolved.absolutePath);
      throw new WorkspacePathError(
        "already_exists",
        `File "${resolved.relativePath}" already exists. Pass overwrite: true to replace it.`,
        { inputPath }
      );
    } catch (error) {
      if (!isErrnoException(error) || error.code !== "ENOENT") {
        throw error;
      }
    }
  }

  const directory = path.dirname(resolved.absolutePath);
  await mkdir(directory, { recursive: true });

  // Re-verify parent directory realpath after creation.
  const canonicalRoot = canonicalizeRoot(root);
  const realDir = await realpath(directory);
  if (!isWithinRoot(canonicalRoot, realDir)) {
    throw new WorkspacePathError(
      "outside_root",
      `Parent directory for "${inputPath}" escapes the workspace root.`,
      { inputPath }
    );
  }

  const realTarget = path.join(realDir, path.basename(resolved.absolutePath));
  if (!isStrictlyInsideRoot(canonicalRoot, realTarget)) {
    throw new WorkspacePathError(
      "outside_root",
      `Path "${inputPath}" resolves outside the workspace root.`,
      { inputPath }
    );
  }

  const tempPath = path.join(
    realDir,
    `.mailquilt-tmp-${process.pid}-${randomBytes(6).toString("hex")}`
  );
  let keepTemp = true;
  try {
    await writeFile(tempPath, content, "utf-8");
    if (overwrite) {
      await rename(tempPath, realTarget);
      keepTemp = false;
    } else {
      await linkOrExclusiveWrite(
        tempPath,
        realTarget,
        content,
        resolved.relativePath,
        inputPath
      );
    }
  } finally {
    if (keepTemp) {
      try {
        await unlink(tempPath);
      } catch {
        // Ignore cleanup failures if the temp file was never created.
      }
    }
  }

  return {
    absolutePath: realTarget,
    relativePath: toPosixRelative(canonicalRoot, realTarget),
  };
};

const linkOrExclusiveWrite = async (
  tempPath: string,
  realTarget: string,
  content: string,
  relativePath: string,
  inputPath: string
): Promise<void> => {
  try {
    await link(tempPath, realTarget);
  } catch (error) {
    if (isErrnoException(error) && error.code === "EEXIST") {
      throw new WorkspacePathError(
        "already_exists",
        `File "${relativePath}" already exists. Pass overwrite: true to replace it.`,
        { cause: error, inputPath }
      );
    }
    if (
      isErrnoException(error) &&
      (error.code === "EPERM" ||
        error.code === "EXDEV" ||
        error.code === "ENOSYS" ||
        error.code === "EOPNOTSUPP" ||
        error.code === "ENOTSUP")
    ) {
      try {
        await writeFile(realTarget, content, { encoding: "utf-8", flag: "wx" });
      } catch (wxError) {
        if (isErrnoException(wxError) && wxError.code === "EEXIST") {
          throw new WorkspacePathError(
            "already_exists",
            `File "${relativePath}" already exists. Pass overwrite: true to replace it.`,
            { cause: wxError, inputPath }
          );
        }
        throw wxError;
      }
      return;
    }
    throw error;
  }
};
