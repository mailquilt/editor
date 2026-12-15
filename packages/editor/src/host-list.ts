/** What a Host app list entry gives before validation. */
export type HostListEntry<Given> = Partial<Given>;

export type HostCheckResult<Offered> =
  | { ok: true; value: Offered }
  | { ok: false; reason: string };

/** Turns an arbitrary host value into a readable string without throwing. */
const describeName = (name: unknown) => {
  if (typeof name === "string") {
    return name;
  }
  try {
    return String(name);
  } catch {
    return Object.prototype.toString.call(name);
  }
};

/** What the console says of an item a Host app list leaves out. */
const leftOut = (
  item: string,
  property: string,
  name: unknown,
  reason: string
) =>
  `<mailquilt-editor> left out ${item} in ${property}, "${describeName(name)}": ${reason}`;

/**
 * Validates a Host app list property (`fonts`, `mergeTags`, `savedRows`,
 * `starterEmails`) once per list: treats `null`/`undefined` as absent,
 * rejects non-iterable values with one property-specific console error, and
 * leaves out invalid or unnamed items.
 */
export const usableHostList = <Given extends { name?: unknown }, Offered>(
  given: Iterable<Given> | undefined,
  {
    allowBlankName = false,
    check,
    item,
    property,
  }: {
    /** Whether a name may be only spaces, which Merge Tags take. */
    allowBlankName?: boolean;
    check: (
      entry: HostListEntry<Given>,
      name: string
    ) => HostCheckResult<Offered>;
    item: string;
    property: string;
  }
): Offered[] => {
  if (given === undefined || given === null) {
    return [];
  }
  if (
    typeof given !== "object" ||
    typeof (given as Partial<Iterable<unknown>>)[Symbol.iterator] !== "function"
  ) {
    console.error(`<mailquilt-editor> left out ${property}: expected a list`);
    return [];
  }
  const usable: Offered[] = [];
  // Each as the host gives it, which from plain JavaScript may be `null`, a
  // primitive, or an empty slot, which `for...of` gives as `undefined`.
  for (const each of given) {
    const entry: HostListEntry<Given> =
      each !== null && typeof each === "object" ? each : {};
    const { name } = entry;
    if (!(typeof name === "string" && (allowBlankName || name.trim()))) {
      console.error(leftOut(item, property, name, "it has no name"));
      continue;
    }
    const checked = check(entry, name);
    if (checked.ok) {
      usable.push(checked.value);
    } else {
      console.error(leftOut(item, property, name, checked.reason));
    }
  }
  return usable;
};
