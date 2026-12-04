import type { ApplyResult, BlocksDocument } from "@mailquilt/core";

import type { Announcements } from "./announcements.js";
import type { FileDropTarget } from "./dragging.js";
import type { HostAppProperties } from "./host-app.js";
import { blocksIn, locate } from "./positions.js";
import type { DropPosition } from "./positions.js";
import { refusalMessage } from "./refusal-notice.js";
import type { StringId } from "./strings.js";
import type { Text } from "./text.js";

/**
 * Why an upload failed: one of the editor's texts, kept by ID so it follows a
 * change to `strings`, or the Host app's own message, as it gave it.
 */
type Why = StringId | { message: string };

/*
 * Uploads through the Host app's `uploadImage`, for an Image Block from Image
 * settings or a drop, or for a Video Block's thumbnail from Video settings, and
 * why a Block's last one failed. An upload is aborted when replaced, its Block
 * is gone, or another email loads (`clear`).
 */

/** The types every email client shows, which the file picker offers. */
export const UPLOADABLE_TYPES = ["image/png", "image/jpeg", "image/gif"];

interface UploadsHost {
  /** Adds empty Image Blocks where a drop landed, and returns their IDs. */
  addImageBlocks: (count: number, position: DropPosition) => string[];
  onDropStart?: () => void;
  onRefusedFiles?: (files: readonly string[]) => void;
  /** Selects a Block that's taken a dropped file. */
  select: (blockId: string) => void;
  uploadImage: () => HostAppProperties["uploadImage"];
  /**
   * Sets an Image Block's URL, or a Video's thumbnail, which the URL's check
   * can refuse. With `wantPlay`, asks for the play button on a new Video
   * thumbnail once applied.
   */
  setImage: (
    blockId: string,
    url: string,
    wantPlay?: boolean
  ) => ApplyResult | undefined;
  /** The email as it is now. */
  email: () => BlocksDocument | undefined;
  announcements: Pick<Announcements, "say">;
  text: Text;
}

export type HostUploadResult =
  | { ok: true; url: string }
  | { ok: false; message?: string };

/**
 * Calls the Host app's `uploadImage` and checks that it resolved with a URL
 * string, normalizing host rejections and missing URLs.
 */
export const uploadWithHost = async (
  uploadImage: NonNullable<HostAppProperties["uploadImage"]>,
  file: File,
  signal: AbortSignal
): Promise<HostUploadResult> => {
  try {
    // A JavaScript Host app can resolve with anything.
    const result: { url?: unknown } | undefined = await uploadImage(file, {
      signal,
    });
    return typeof result?.url === "string"
      ? { ok: true, url: result.url }
      : { ok: false };
  } catch (error) {
    return error instanceof Error && error.message
      ? { message: error.message, ok: false }
      : { ok: false };
  }
};

const isUploadable = (file: File) => UPLOADABLE_TYPES.includes(file.type);

export const createImageUploads = ({
  addImageBlocks,
  announcements,
  email: current,
  onDropStart,
  onRefusedFiles,
  select,
  setImage,
  text,
  uploadImage: hostUploadImage,
}: UploadsHost) => {
  /** Each upload that's running, by its Block. */
  const running = new Map<string, AbortController>();
  /** Why a Block's last upload failed, and its URL then, while that stays. */
  const failures = new Map<string, { src: unknown; why: Why }>();

  const messageOf = (why: Why) =>
    typeof why === "string" ? text(why) : why.message;

  /** The Image Block's URL, or a Video's thumbnail, if it has one. */
  const srcOf = (blockId: string) => {
    const email = current();
    const block = email && locate(email, blockId)?.block;
    if (block?.type === "video") {
      return block.props.thumbnail;
    }
    return block?.type === "image" ? block.props.src : undefined;
  };

  /**
   * Says why, and stores the failure on the Block unless another upload is
   * actively running on it.
   */
  const fail = (
    blockId: string,
    why: Why,
    fileName?: string,
    record = true
  ) => {
    if (record) {
      failures.set(blockId, { src: srcOf(blockId), why });
    }
    const message = messageOf(why);
    announcements.say(
      fileName ? text("upload.ofFiles", { files: fileName, message }) : message
    );
  };

  const abort = (blockId: string) => {
    running.get(blockId)?.abort();
    running.delete(blockId);
  };

  /**
   * Uploads a file as the Image Block's image (or Video's thumbnail), in place
   * of any upload it already has running. A file of another type is refused
   * first, and leaves a running upload (and its status) untouched.
   */
  const upload = async (
    blockId: string,
    file: File,
    named = false,
    wantPlay = false
  ) => {
    const uploadImage = hostUploadImage();
    if (!uploadImage) {
      return;
    }
    const fileName = named ? file.name : undefined;
    if (!isUploadable(file)) {
      fail(blockId, "upload.wrongType", fileName, !running.has(blockId));
      return;
    }
    abort(blockId);
    failures.delete(blockId);
    const controller = new AbortController();
    running.set(blockId, controller);
    // The canvas shows it too, where a screen reader isn't.
    announcements.say(text("upload.started"));
    const uploaded = await uploadWithHost(uploadImage, file, controller.signal);
    // Aborted, or replaced by another upload.
    if (running.get(blockId) !== controller) {
      return;
    }
    running.delete(blockId);
    if (!uploaded.ok) {
      fail(
        blockId,
        uploaded.message ? { message: uploaded.message } : "upload.failed",
        fileName
      );
      return;
    }
    const result = setImage(blockId, uploaded.url, wantPlay);
    if (result?.ok || result?.code === "unchanged") {
      announcements.say(text("upload.done"));
    } else {
      fail(blockId, "invalid.imageUrl", fileName);
    }
  };

  return {
    /** Aborts every upload, and forgets every failure, for a new email. */
    clear: () => {
      for (const blockId of running.keys()) {
        abort(blockId);
      }
      failures.clear();
    },

    /**
     * Files dropped on an Image Block, which takes the first image, or where
     * they land on the canvas. Each other image adds an Image Block there, in order,
     * which uploads on its own. A file of another type adds none, and is
     * refused by its name. The last Block to take a file is selected, and
     * returned.
     */
    drop: (files: File[], target: FileDropTarget) => {
      if (files.length > 0) {
        onDropStart?.();
      }
      const email = current();
      let rest = files;
      let position: DropPosition;
      let selected: string | undefined;
      if ("blockId" in target) {
        const at = email && locate(email, target.blockId);
        // With no image, the Block says why the first file is refused.
        const first = files.find(isUploadable) ?? files[0];
        if (!(at && first)) {
          return;
        }
        upload(target.blockId, first, true);
        selected = target.blockId;
        rest = files.filter((file) => file !== first);
        position = { columnId: at.columnId, index: at.index + 1 };
      } else {
        position = target;
      }
      const images = rest.filter(isUploadable);
      const blockIds = addImageBlocks(images.length, position);
      for (const [index, blockId] of blockIds.entries()) {
        upload(blockId, images[index] as File, true);
      }
      selected = blockIds.at(-1) ?? selected;
      if (selected !== undefined) {
        select(selected);
      }
      const refused = rest.filter((file) => !isUploadable(file));
      if (refused.length > 0) {
        const names = refused.map(({ name }) => name);
        announcements.say(refusalMessage({ files: names }, text));
        onRefusedFiles?.(names);
      }
      return selected === undefined
        ? undefined
        : { blockId: selected, refusedFiles: refused.length > 0 };
    },

    /** Why the Block's last upload failed, until its next one or a new URL. */
    errorOf: (blockId: string) => {
      const failure = failures.get(blockId);
      return failure && failure.src === srcOf(blockId)
        ? messageOf(failure.why)
        : undefined;
    },

    isUploading: (blockId: string) => running.has(blockId),

    /** After each change, aborts the uploads whose Blocks are gone. */
    onChange: () => {
      // It runs after every change, and the email is copied to look.
      if (running.size === 0) {
        return;
      }
      const email = current();
      const blockIds = new Set(
        email ? blocksIn(email).map(({ id }) => id) : []
      );
      for (const blockId of running.keys()) {
        if (!blockIds.has(blockId)) {
          abort(blockId);
        }
      }
    },

    upload,
  };
};
