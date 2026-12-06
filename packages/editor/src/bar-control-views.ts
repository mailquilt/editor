import { html, nothing } from "lit";
import type { TemplateResult } from "lit";

import { UPLOADABLE_TYPES } from "./image-uploads.js";

/**
 * Opens the file picker, with only the types an upload takes. The picker is
 * the button's, so it's no Tab stop of its own.
 */
export const renderUpload = (
  blockId: string,
  uploadImage: (blockId: string, file: File) => void,
  label: string,
  attributes: {
    action?: string;
    className: string;
    describedBy?: string;
    icon?: TemplateResult;
  }
) => html`
  <button
    aria-describedby=${attributes.describedBy ?? nothing}
    class=${attributes.className}
    data-action=${attributes.action ?? nothing}
    tabindex=${attributes.action ? "-1" : nothing}
    type="button"
    @click=${({ currentTarget }: MouseEvent) =>
      (
        (currentTarget as Element).nextElementSibling as HTMLInputElement
      ).click()}
  >
    ${attributes.icon ?? nothing}<span>${label}</span>
  </button>
  <input
    accept=${UPLOADABLE_TYPES.join(",")}
    hidden
    type="file"
    @change=${({ currentTarget }: Event) => {
      const input = currentTarget as HTMLInputElement;
      const [file] = input.files ?? [];
      // So the same file can be picked again.
      input.value = "";
      if (file) {
        uploadImage(blockId, file);
      }
    }}
  />
`;
