---
"@mailquilt/editor": minor
"@mailquilt/react": minor
---

Breaking, for the `HostAppProperties` type and element subclasses: every word the editor and the Shell show or read out to a screen reader can be replaced through the new `strings` property, by ID, such as to translate the editor. `STRINGS`, from `@mailquilt/editor` and from `@mailquilt/editor/strings`, which defines no elements, lists every ID with its English, which stays for any you leave out. What varies, such as a Row's number, is a placeholder such as `{row}`. `language` sets the language the editor marks its words with. The Shell and both React components pass `strings` on, and the `MailQuiltStrings` and `StringId` types describe it. A refused paste now says why in the editor's own words, such as "Can't paste. It was copied from a newer version of the editor.", rather than in core's English reason.

What changes for a host:

- `<mail-quilt>` and `<mail-quilt-shell>` gain the `strings` property, and `MailQuilt` and `MailQuiltShell` gain the `strings` prop. A `MailQuilt` or `MailQuiltShell` subclass that declares its own `strings` of another type no longer compiles (TS2416); rename that member.
- The exported `HostAppProperties` type gains `strings`. Code that uses it as usual keeps compiling: `MailQuiltProps` and `MailQuiltShellProps` objects, setting properties on the element, and `implements HostAppProperties`. Code that needs every property stops compiling until it adds `strings`, such as `Required<HostAppProperties>` or a `{ [Name in keyof HostAppProperties]-?: … }` list.
- `STRINGS`, `StringId`, and `MailQuiltStrings` are new in `0.4.0`. A partial translation typed `MailQuiltStrings`, or a full one spread from `STRINGS`, stays compatible as releases add string IDs; once `0.4.0` ships, adding new IDs breaks an exhaustive `Record<StringId, string>` written out ID by ID.
