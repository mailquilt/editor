/**
 * A host may set `value` on `<mailquilt-editor>` or the Shell before the element is
 * defined, which leaves an own property in front of the class's setter. From
 * the constructor, this passes it to the setter.
 */
export const takeValueSetEarly = (element: { value: unknown }) => {
  if (Object.hasOwn(element, "value")) {
    const { value } = element;
    Reflect.deleteProperty(element, "value");
    element.value = value;
  }
};

/**
 * Captures and deletes own properties assigned onto a custom element before
 * `customElements.define()` ran, without invoking setters in the constructor
 * (preserving SSR/Node safety and lazy child creation).
 */
export const capturePropertiesSetEarly = (
  element: object,
  names: readonly string[]
): Map<string, unknown> => {
  const captured = new Map<string, unknown>();
  const record = element as Record<string, unknown>;
  for (const name of names) {
    if (Object.hasOwn(element, name)) {
      captured.set(name, record[name]);
      Reflect.deleteProperty(element, name);
    }
  }
  return captured;
};
