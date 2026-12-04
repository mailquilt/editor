const PLACE_QUERY_METHODS = new Set([
  "closest",
  "querySelector",
  "querySelectorAll",
]);

interface AstNode {
  arguments?: AstNode[];
  callee?: AstNode;
  name?: string;
  property?: AstNode;
  quasis?: { value?: { raw?: string } }[];
  type?: string;
  value?: unknown;
}

interface RuleContext {
  report: (descriptor: { message: string; node: AstNode }) => void;
}

const hasDataPlace = (node: AstNode): boolean => {
  if (node.type === "Literal" && typeof node.value === "string") {
    return node.value.includes("data-place");
  }
  if (node.type === "TemplateLiteral" && Array.isArray(node.quasis)) {
    return node.quasis.some(
      (quasi) =>
        typeof quasi.value?.raw === "string" &&
        quasi.value.raw.includes("data-place")
    );
  }
  return false;
};

export default {
  meta: {
    name: "mailquilt-editor",
  },
  rules: {
    "no-raw-data-place": {
      create(context: RuleContext) {
        return {
          CallExpression(node: AstNode) {
            if (
              node.callee?.type !== "MemberExpression" ||
              node.callee.property?.type !== "Identifier" ||
              !node.callee.property.name ||
              !PLACE_QUERY_METHODS.has(node.callee.property.name)
            ) {
              return;
            }
            const firstArg = node.arguments?.[0];
            if (firstArg && hasDataPlace(firstArg)) {
              context.report({
                message:
                  "Query editor places through editor-places.ts helpers instead of raw [data-place] selectors (ADR 0007).",
                node: firstArg,
              });
            }
          },
        };
      },
    },
  },
};
