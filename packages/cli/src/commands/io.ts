import { readFile } from "node:fs/promises";
import path from "node:path";

/** Stream and working-directory bindings injected into CLI command runners. */
export interface CliIo {
  readonly stdout: { write: (chunk: string) => unknown };
  readonly stderr: { write: (chunk: string) => unknown };
  readonly stdin?: AsyncIterable<Uint8Array | string> | undefined;
  readonly cwd?: string | undefined;
}

/** Default Node process stdio bindings used when a command runner is called without `io`. */
export const DEFAULT_CLI_IO: CliIo = {
  stderr: process.stderr,
  stdin: process.stdin,
  stdout: process.stdout,
};

/** Reads UTF-8 text from a file path or from `stdin` when `inputFile` is `"-"`. */
export const readInputText = async (
  inputFile: string,
  cwd: string,
  io: CliIo
): Promise<string> => {
  if (inputFile === "-") {
    const stream = io.stdin ?? process.stdin;
    const chunks: string[] = [];
    const decoder = new TextDecoder();
    for await (const chunk of stream) {
      chunks.push(
        typeof chunk === "string"
          ? chunk
          : decoder.decode(chunk, { stream: true })
      );
    }
    chunks.push(decoder.decode());
    return chunks.join("");
  }
  return await readFile(path.resolve(cwd, inputFile), "utf-8");
};
