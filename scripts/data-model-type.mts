/** Render a JSON Schema node as a compact, readable type expression. */
export function dataModelType(node: any, root: any = undefined, seen = new Set<string>()): string {
  if (!node || typeof node !== "object") return "unknown";
  if (node.$ref?.startsWith("#/") && root) {
    const reference: string = node.$ref;
    if (seen.has(reference)) return "JSONValue";
    const target = reference.slice(2).split("/").reduce((value: any, part: string) => value?.[part.replaceAll("~1", "/").replaceAll("~0", "~")], root);
    if (!target) return "unknown";
    const next = new Set(seen).add(reference);
    const type = dataModelType(target, root, next);
    return type.includes("JSONValue") ? "JSONValue" : type;
  }
  const alternatives = node.anyOf ?? node.oneOf;
  if (alternatives) return [...new Set(alternatives.map((item: any) => dataModelType(item, root, seen)))].join(" | ");
  if (Array.isArray(node.type)) return node.type.join(" | ");
  if (node.type === "array") return `array<${dataModelType(node.items, root, seen)}>`;
  if (node.type === "object" && typeof node.additionalProperties === "object") {
    return `record<string, ${dataModelType(node.additionalProperties, root, seen)}>`;
  }
  return node.type ?? (node.$ref ? "object" : "unknown");
}
