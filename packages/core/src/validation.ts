import * as v from "valibot";

export const describeIssues = (issues: readonly v.BaseIssue<unknown>[]) =>
  issues
    .map((issue) => {
      const path = v.getDotPath(issue);
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join("; ");

/** Checks what `owner`'s properties would become. */
export const parseProps = <Output extends object>(
  schema: v.GenericSchema<unknown, Output>,
  props: unknown,
  owner: string
) => {
  const result = v.safeParse(schema, props);
  return result.success
    ? { ok: true as const, props: result.output }
    : {
        ok: false as const,
        reason: `Invalid props for ${owner}: ${describeIssues(result.issues)}`,
      };
};

const jsonSchemaOmittedChecks = new WeakSet<object>();

/**
 * Marks a Valibot `check` action as intentionally omitted from the generated
 * JSON Schema because JSON Schema can't express it (enforced by `loadDocument`).
 */
export const omitFromJsonSchema = <
  TInput,
  const TMessage extends v.ErrorMessage<v.CheckIssue<TInput>> | undefined =
    undefined,
>(
  action: v.CheckAction<TInput, TMessage>
): v.CheckAction<TInput, TMessage> => {
  jsonSchemaOmittedChecks.add(action.requirement);
  return action;
};

/**
 * Whether a `v.check` action's requirement was marked with `omitFromJsonSchema`.
 * For Mail Quilt's own build: not documented, and not yet a promise to hosts.
 */
export const isOmittedFromJsonSchema = (requirement: unknown) =>
  typeof requirement === "function" && jsonSchemaOmittedChecks.has(requirement);
