import type {
  BlocksDocument,
  BlockType,
  ConditionOperator,
  CustomBlockDefinition,
  DisplayCondition,
  LockConfig,
  RowLayout,
  RowLoop,
} from "@mailquilt/core";
import type { nothing, TemplateResult } from "lit";

import type { AddingState, AddPlace } from "./adding.js";
import type { AiController } from "./ai-controller.js";
import type { BackgroundImageController } from "./background-image-control.js";
import type { BarPanelsState } from "./bar-panels.js";
import type { NotOnDevice } from "./canvas.js";
import type { ColorPickerController } from "./color-picker.js";
import type { CustomBlockController } from "./custom-block-view.js";
import type { ShownFieldPicker } from "./field-merge-tags.js";
import type { EmailField } from "./host-app.js";
import type { HtmlController } from "./html-block-view.js";
import type { MediaPickKind } from "./media-library.js";
import type {
  BlockPosition,
  ColumnPosition,
  Direction,
  RowPosition,
} from "./positions.js";
import type { RowsListState } from "./rows-list.js";
import type { SaveRowPanelApi } from "./save-row.js";
import type { OfferedSavedRow } from "./saved-rows.js";
import type { SettingsDrafts } from "./settings-drafts.js";
import type { ShownSlashMenu } from "./slash-menu.js";
import type { StylePanelController } from "./style-panel.js";
import type { TableController } from "./table-block-view.js";
import type { ShownMergeTagPicker } from "./text-block-view.js";
import type { ListType, TextFormats, ToggleableMark } from "./text-commands.js";
import type { Text } from "./text.js";
import type { Device } from "./top-bar.js";
import type { Videos } from "./videos.js";

/**
 * How the Add panel and picker, the Rows list, the Selection bar and its More
 * panel, and the format bar reach the editor. They touch nothing else of
 * `<mailquilt-editor>` or the Canvas. A new copy for each update.
 *
 * An action that does more from the keyboard, such as moving focus or showing
 * its ring, takes `fromKeyboard`, which a button's click gives as
 * `detail === 0`: a key clicks a button with a `detail` of 0, and a pointer
 * with the number of clicks.
 */
export type PanelApi = EmailPanelApi & OwnPanelsApi;

/**
 * What a host's own panel would need: the email, what's selected, and every
 * change to them. It's private, so that offering the editor in parts
 * later means documenting it (ADR 0004).
 */
interface EmailPanelApi {
  /** The email as the editor shows it. */
  email: BlocksDocument;
  /** The selected Block, and where it is. Unset while a Row is selected. */
  selectedBlock: BlockPosition | undefined;
  /** The selected Row, and where it is. Unset while a Block is selected. */
  selectedRow: RowPosition | undefined;
  /** The selected Column, and where it is. Unset unless one is selected. */
  selectedColumn: ColumnPosition | undefined;
  /** Whether focus is in the selected Block's text or its format bar. */
  editingText: boolean;
  /** Each of the editor's texts, in the Host app's words where it gives them. */
  text: Text;
  /**
   * The formats at the cursor in the selected Block's text. Unset until the text
   * has its editor, and the buttons wait for it.
   */
  formats: TextFormats | undefined;

  /**
   * Adds a Block, selects it, ready to type in if it has text, and says where
   * it went. It goes after the selected Block, at the end of the selected
   * Column or the selected Row's first Column, or else at the end of the email.
   */
  addBlock: (blockType: BlockType) => void;
  /** Adds a Block at a place, as `addBlock` does, and closes the picker. */
  addBlockAt: (blockType: BlockType, at: AddPlace) => void;
  /** Adds a registered Custom Block (including built-in Countdown) by its `customType`. */
  addCustomBlock?: ((customType: string) => void) | undefined;
  /** Adds a registered Custom Block at a specific Canvas place, closing the picker. */
  addCustomBlockAt?: ((customType: string, at: AddPlace) => void) | undefined;
  /**
   * After the selected Row, or the selected Column's or Block's Row, or else at
   * the end, and selects it.
   */
  addRow: (layout: RowLayout, fromKeyboard: boolean) => void;
  /** A copy of a Saved Row where `addRow` adds one, selected, and said. */
  addSavedRow: (saved: OfferedSavedRow, fromKeyboard: boolean) => void;
  /** The selected Block. From the keyboard, focus goes to its neighbour. */
  deleteBlock: (fromKeyboard: boolean) => void;
  /**
   * From the keyboard, the neighbouring Row is selected, and focus stays on
   * the Selection bar, so the next press deletes that Row.
   */
  deleteRow: (rowId: string, fromKeyboard: boolean) => void;
  /**
   * A copy of the selected Block right after it, which is selected. From the
   * keyboard, focus goes to the copy.
   */
  duplicateBlock: (fromKeyboard: boolean) => void;
  /** A copy of a Row right after it, which is selected. */
  duplicateRow: (rowId: string) => void;
  /** The selected Block, one step. */
  moveBlock: (direction: Direction) => void;
  moveRow: (rowId: string, direction: "down" | "up") => void;
  setRowLayout: (rowId: string, layout: RowLayout) => void;
  /** In the selected Block's text. */
  toggleMark: (mark: ToggleableMark) => void;
  /** In the selected Block's text, which a Heading's can't be. */
  toggleList: (type: ListType) => void;
  insertLineBreak: () => void;
  /**
   * Types `{{` in the selected Block's text, which opens the Merge Tag picker.
   * Unset while the Host app gives no `mergeTags`.
   */
  insertMergeTag: (() => void) | undefined;
  /**
   * Uploads a file through the Host app's `uploadImage`, as an Image Block's
   * image or Video Block's thumbnail (`wantPlay` arms drawing a play button if
   * the upload succeeds). Unset while the Host app gives no `uploadImage`.
   */
  uploadImage:
    | ((blockId: string, file: File, wantPlay?: boolean) => void)
    | undefined;
  /**
   * Why a Block's last image or thumbnail upload failed, until its next one or
   * a new URL.
   */
  uploadErrorOf: (blockId: string) => string | undefined;
  /**
   * Opens the Host app's `pickImage` override or the built-in Media Library
   * modal for `blockId`. Unset when neither `media` nor `pickImage` is set.
   */
  openMedia:
    | ((
        blockId: string,
        kind: MediaPickKind,
        opener?: HTMLElement,
        fromKeyboard?: boolean
      ) => void)
    | undefined;
  /**
   * Which media picker mode is active: `"pick"` when `pickImage` is set,
   * `"library"` when `media` is set, or `undefined` when neither is set.
   */
  mediaPickerMode: "library" | "pick" | undefined;
  /**
   * Last refusal or error from the Host app's `pickImage` for `blockId`, until
   * its URL changes or another pick runs.
   */
  mediaErrorOf: (
    blockId: string
  ) => { count: number; message: string } | undefined;
  /**
   * A Video's play button, a thumbnail a YouTube link fills in, and what a
   * new thumbnail changes.
   */
  videos: Pick<
    Videos,
    "choosePlay" | "failureOf" | "fillThumbnail" | "isAdding" | "wantPlay"
  >;
  /** Selects a Row instead of any Block, which the Selection bar then shows. */
  selectRow: (rowId: string, fromKeyboard: boolean) => void;
  /**
   * Selects a Row from the Rows list, and scrolls the Canvas to it. Focus goes
   * to the Row in the list, so its keys go on working there.
   */
  selectRowInList: (rowId: string, fromKeyboard: boolean) => void;
  /** Selects a Column, which the Selection bar then shows. */
  selectColumn: (columnId: string, fromKeyboard: boolean) => void;
  /** Selects nothing, so the Selection bar shows the email's settings. */
  selectEmail: (fromKeyboard: boolean) => void;
  /** Puts the selected Block or Row on the clipboard, as Ctrl/⌘+C does. */
  copySelected: () => void;
  /** Copies the selected Block or Row, then deletes it, as Ctrl/⌘+X does. */
  cutSelected: (fromKeyboard: boolean) => void;
  /**
   * Pastes what's on the clipboard after the selected Block or Row, as Ctrl/⌘+V
   * does, once the browser lets the editor read it.
   */
  pasteBelow: (fromKeyboard: boolean) => void;
  /** Opens Check, where the email is shown as it's exported. */
  openCheck: () => void;
}

/**
 * The editor's own panels: what they show beyond the email and what's selected,
 * which the editor keeps because they're drawn afresh on each update, and what
 * changes it. A host's own panel would keep its own.
 */
export interface OwnPanelsApi {
  /** When `true`, the editor is in host-enforced read-only mode (UI mutations disabled). */
  readOnly?: boolean | undefined;
  /** Whether `allowHtmlBlock` host opt-in is enabled (default: `false`). */
  allowHtmlBlock?: boolean | undefined;
  /** Allowed Block types in the left rail, Add panel and picker (default: all). */
  allowedBlocks?: readonly BlockType[] | undefined;
  /** Resolved map of built-in + host Custom Block definitions. */
  customBlocks?: ReadonlyMap<string, CustomBlockDefinition> | undefined;
  /** Whether built-in Custom Blocks like Countdown are offered in Add/picker. */
  offersBuiltinCustomBlocks?: boolean | undefined;
  /** Table Block inline cell & row/column controller. */
  table?: TableController | undefined;
  /** HTML Block Preview/Code & sheet controller. */
  htmlBlock?: HtmlController | undefined;
  /** Custom Block Inspector draft/commit controller. */
  customBlock?: CustomBlockController | undefined;
  /** Unified Mailquilt custom Color Picker popover/sheet controller. */
  colorPicker?: ColorPickerController | undefined;
  /** Unified Email style sections & font picker controller rendered inside the Email Inspector. */
  emailStyle?: StylePanelController | undefined;
  /** Specific Email Inspector fields hidden by the Host app (`hideEmailFields`). */
  hideEmailFields?: readonly EmailField[] | undefined;
  /** When `true`, hides Colors, Typography, and Buttons in the Email Inspector. */
  hideEmailStyle?: boolean | undefined;
  /** Row & Column Background Image controller. */
  backgroundImage?: BackgroundImageController | undefined;
  /** Generic media picker hook for Background Images and Custom Block `image` fields. */
  pickImageAsset?:
    | ((options: {
        currentSrc?: string | undefined;
        fromKeyboard: boolean;
        onPicked: (url: string) => boolean | undefined;
        opener?: HTMLElement | undefined;
        targetId: string;
      }) => void)
    | undefined;
  /** Generic image upload hook for Background Images and Custom Block `image` fields. */
  uploadAsset?:
    | ((
        file: File,
        onUploaded: (url: string) => void,
        onFailed?: (message: string) => void
      ) => void)
    | undefined;
  /** Optional Format v6 dynamic & governance inspector controls. */
  dynamic?:
    | {
        readonly allowedOperators: readonly ConditionOperator[];
        readonly canAddCondition: boolean;
        readonly canAddLoop: boolean;
        readonly canLock: boolean;
        readonly canUnlock: boolean;
        readonly canUpdateSyncedRow: boolean;
        readonly setCondition: (
          kind: "block" | "row",
          id: string,
          condition: DisplayCondition | null
        ) => void;
        readonly setLoop: (rowId: string, loop: RowLoop | null) => void;
        readonly setLock: (
          kind: "block" | "row",
          id: string,
          lock: LockConfig | null
        ) => void;
        readonly detachSyncedRow: (rowId: string) => void;
        readonly updateSyncedRow: (rowId: string) => void;
      }
    | undefined;
  /** Optional AI controller when the Host app provides `ai`. Unset renders zero AI UI. */
  ai?: AiController | undefined;
  /** Lazy-loaded AI Rewrite renderer for the format bar (set when AI module is ready). */
  renderAiRewrite?:
    | ((
        controller: AiController,
        text: Text,
        phone: boolean
      ) => TemplateResult | typeof nothing)
    | undefined;
  /** The Add panel and the picker, while they're open. */
  adding: AddingState;
  /**
   * The device the Canvas shows the email on, which decides whether a field
   * that can have a Phone value changes it.
   */
  device: Device;
  /** How the Canvas shows what isn't on `device`. */
  notOnDevice: NotOnDevice;
  /**
   * Whether the editor is laid out for a phone, where the Selection bar is at
   * the bottom, and More, the Add panel and the bar's popovers are sheets.
   */
  phone: boolean;
  /**
   * Check's Problem fix note, mounted inside an open phone sheet so the
   * top-layer `<dialog>` doesn't cover it.
   */
  fixNote?: TemplateResult | typeof nothing;
  /** Visible refusal notice for a phone More sheet or floating More panel action such as Paste below. */
  refusalNotice?: TemplateResult | typeof nothing;
  /**
   * What the Selection bar has open, and whether More is docked beside the
   * email, where it fits, rather than floating over it.
   */
  bar: BarPanelsState & { docked: boolean };
  /**
   * Set while the link field is open, with what's typed in it once it's
   * changed. Each refusal counts, so the same one again is a new alert and is
   * read out.
   */
  linkField: { refusals: number; typed?: string } | undefined;
  /** Whether Simple writing mode preset is currently active. */
  simple?: boolean;
  /** Set while the inline `/` slash menu is open in the selected Text Block. */
  slashMenu?: ShownSlashMenu | undefined;
  /** Set while the Merge Tag picker is open in the selected Block's text. */
  mergeTagPicker: ShownMergeTagPicker | undefined;
  /**
   * The Merge Tag picker for the fields that hold text or a URL: where it's
   * open, and what a click on a tag does. Unset while the Host app gives no
   * `mergeTags`.
   */
  fieldMergeTags:
    | { shown: ShownFieldPicker | undefined; pick: (index: number) => void }
    | undefined;
  /** What's typed in the settings fields and isn't the email's value. */
  drafts: SettingsDrafts;
  /** The Host app's Saved Rows that the editor offers, in its order. */
  savedRows: readonly OfferedSavedRow[];
  /** A Saved Row as the Canvas would draw it in this email, at its width. */
  savedRowPicture: (saved: OfferedSavedRow) => TemplateResult;
  /** Whether the person expanded or collapsed the Rows list. */
  rowsList: RowsListState;
  /**
   * Saving a Row back to the Host app's Saved Rows library. Unset when the
   * Host app doesn't provide `saveRow`, so zero Save Row UI is rendered.
   */
  saveRow?: SaveRowPanelApi | undefined;

  /** Expands the Rows list, or collapses it, by whether it's `expanded` now. */
  toggleRowsList: (expanded: boolean, fromKeyboard: boolean) => void;

  /** Opens the Add panel, with focus in its search. */
  openAddPanel: (fromKeyboard: boolean) => void;
  /** Closes the Add panel, with focus back where it was if `returnFocus`. */
  closeAddPanel: (returnFocus: boolean) => void;
  /** Opens the picker at a place on the Canvas, with focus in it. */
  openPicker: (at: AddPlace, fromKeyboard: boolean) => void;
  /** Closes the open Canvas picker, returning focus if `returnFocus`. */
  closeAddPicker: (returnFocus: boolean) => void;
  /** What's typed in the Add panel's or the picker's search. */
  searchAdd: (where: "panel" | "picker", query: string) => void;
  /** Opens a popover from the Selection bar, by its button's `data-action`. */
  togglePopover: (id: string) => void;
  /** Shows a Row's, Column's, or Block's padding by side, or as one value while it's the same. */
  showPaddingBySide: (targetId: string, bySide: boolean) => void;
  /** Opens the chip's menu, or closes it. */
  toggleMenu: () => void;
  /** Closes the chip's menu, with focus back on the chip if `returnFocus`. */
  closeMenu: (returnFocus: boolean) => void;
  /** Moves focus to an action button or field inside the Right Inspector after render. */
  focusMore: (target: { action: string } | { draftKey: string }) => void;
  /** Opens More, with focus in it from the keyboard, or closes it. */
  toggleMore: (fromKeyboard: boolean) => void;
  /** Closes More, with focus back on its button if `returnFocus`. */
  closeMore: (returnFocus: boolean) => void;
  /** Closes the bar's popover, with focus back on its button if `returnFocus`. */
  closePopover: (returnFocus: boolean) => void;
  /** Opens the link field for the selected Block's text. */
  openLinkField: () => void;
  /** Keeps what's typed in the link field, so it can show what will be saved. */
  typeLink: (typed: string) => void;
  /**
   * Links the text to the link `linkToSave` gives, unless it isn't allowed,
   * which the field then says.
   */
  submitLink: (href: string) => void;
  removeLink: () => void;
  cancelLink: () => void;
  /** Optional draft fallback text typed in the open Merge Tag picker. */
  mergeTagFallback?: string | undefined;
  /** Updates the draft fallback text for the open Merge Tag picker. */
  onMergeTagFallbackChange?: ((value: string) => void) | undefined;
  /** Closes the Merge Tag picker from its fallback input and returns focus to text. */
  onMergeTagFallbackCancel?: (() => void) | undefined;
  /** Puts in the open picker's tag at `index`, as a click on it does. */
  pickMergeTag: (index: number, fallbackOverride?: string) => void;
  /** Executes the open slash menu's item at `index`, or the highlighted item. */
  pickSlashItem: (index?: number) => void;
  /** Opens the Right Inspector drawer and focuses a field by `draftKey`. */
  openInspectorField: (draftKey: string, fromKeyboard: boolean) => void;
}
