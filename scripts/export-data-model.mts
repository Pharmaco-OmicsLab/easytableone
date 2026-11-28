import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
  AnalysisPlanSchema,
  ColumnTypeSchema,
  FormattedTableSchema,
  JournalRulesetSchema,
  PostHocSchema,
  SchemaSchema,
  StatisticalResultsSchema,
  StatisticalTestSchema,
  TestMethodSchema,
} from "../src/core/types/index.ts";
import { ModelingResultsSchema } from "../src/core/modeling/schemas.ts";
import { ReproducibilityRecordSchema } from "../src/core/export/reproducibilitySchema.ts";
import { dataModelType } from "./data-model-type.mts";
import { BUNDLE_ONLY_EXPORTS, OTHER_EXPORTS } from "../src/core/export/exportInventory.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const definitions = [
  ["Schema", SchemaSchema],
  ["AnalysisPlan", AnalysisPlanSchema],
  ["StatisticalResults", StatisticalResultsSchema],
  ["JournalRuleset", JournalRulesetSchema],
  ["FormattedTable", FormattedTableSchema],
  ["ModelingResults", ModelingResultsSchema],
  ["ReproducibilityRecord", ReproducibilityRecordSchema],
] as const;

function title(name: string) {
  return name.replace(/([a-z])([A-Z])/g, "$1 $2");
}
export function assertPropertyDescriptions(node: any, path = "schema"): void {
  if (!node || typeof node !== "object") return;
  for (const [key, child] of Object.entries(node.properties ?? {}) as Array<[string, any]>) {
    if (typeof child.description !== "string" || !child.description.trim()) {
      throw new Error(`Missing schema description for ${path}.${key}`);
    }
  }
  for (const [key, child] of Object.entries(node)) {
    assertPropertyDescriptions(child, `${path}.${key}`);
  }
}
function objectFor(schema: z.ZodType, name: string, appVersion: string) {
  const jsonSchema = z.toJSONSchema(schema, { target: "draft-2020-12", io: "input" }) as Record<string, any>;
  jsonSchema.$id = `https://pharmaco-omicslab.github.io/easytableone/schemas/v${appVersion}/${name}.schema.json`;
  jsonSchema.title = title(name);
  jsonSchema.description = `${title(name)} data contract. Zod runtime refinements for journal provenance dates and P-value thresholds remain authoritative and are not expressible in JSON Schema.`;
  jsonSchema.version = appVersion;
  return jsonSchema;
}
export function generateDataModelOutputs(appVersion: string, journalIds: string[]): Record<string, string> {
const schemas = Object.fromEntries(definitions.map(([name, schema]) => [name, objectFor(schema, name, appVersion)]));
// Documentation only: runtime intentionally leaves plotData unchecked to avoid copying patient-level arrays.
const plotDataDocumentation = z.object({
  type: z.enum(["continuous", "categorical"]).describe("Kind of variable represented in the plot data."),
  raw: z.array(z.object({ val: z.union([z.string(), z.number()]).describe("Observed value for one plotted observation."), group: z.string().describe("Group code for that observation.") })).describe("Observed values used to draw the plot."),
  qq: z.object({
    points: z.array(z.object({ theoretical: z.number().describe("Theoretical quantile."), sample: z.number().describe("Observed sample quantile."), group: z.string().describe("Group code for this point.") })).describe("Points used in the quantile-quantile plot."),
    lines: z.array(z.object({ x: z.number().describe("Horizontal coordinate."), y: z.number().describe("Vertical coordinate."), group: z.string().describe("Group code for this line point.") })).describe("Reference line points for each group."),
  }).optional().describe("Quantile-quantile plot data when available."),
}).describe("Observation-level plot data is not validated at runtime for performance and is absent from reproducibility records.");
schemas.StatisticalResults.properties.perVariable.items.properties.plotData = z.toJSONSchema(plotDataDocumentation, { target: "draft-2020-12", io: "input" });
for (const [name, schema] of Object.entries(schemas)) assertPropertyDescriptions(schema, name);
const outputs: Record<string, string> = {};
for (const [name, jsonSchema] of Object.entries(schemas)) outputs[`schemas/${name}.schema.json`] = `${JSON.stringify(jsonSchema, null, 2)}\n`;

function resolveNode(node: any, rootNode: any): any {
  if (!node || typeof node !== "object") return node;
  if (node.$ref?.startsWith("#/")) {
    const resolved = node.$ref.slice(2).split("/").reduce((value: any, part: string) => value?.[part.replaceAll("~1", "/").replaceAll("~0", "~")], rootNode);
    return resolved ? { ...resolved, ...node } : node;
  }
  const branch = (node.anyOf ?? node.oneOf)?.find((item: any) => item.type !== "null" && (item.properties || item.$ref));
  return branch ? { ...resolveNode(branch, rootNode), ...node } : node;
}
function collectFields(obj: any, prefix = "", depth = 0, rootNode = obj): Array<{ path: string; type: string; required: boolean; values: string; description: string }> {
  obj = resolveNode(obj, rootNode);
  if (!obj?.properties || depth > 1) return [];
  const required = new Set<string>(obj.required ?? []);
  return Object.entries(obj.properties).flatMap(([key, raw]: [string, any]) => {
    const fieldPath = prefix ? `${prefix}.${key}` : key;
    const type = dataModelType(raw, rootNode);
    const values = raw.enum?.join(", ") ?? "";
    const description = raw.description;
    if (!description) throw new Error(`Missing dictionary description for ${fieldPath}`);
    const resolved = resolveNode(raw, rootNode);
    const nested = resolved.items ?? (typeof resolved.additionalProperties === "object" ? resolved.additionalProperties : resolved);
    return [{ path: fieldPath, type, required: required.has(key), values, description }, ...collectFields(nested, fieldPath, depth + 1, rootNode)];
  });
}
let dictionary = `# Data model field dictionary\n\nThis document describes EasyTableOne v${appVersion}.\n\nGenerated by \`pnpm data-model:export\`.\n`;
for (const [name] of definitions) {
  dictionary += `\n## ${title(name)}\n\n| Field path | Type | Required | Allowed values | Description |\n|---|---|---|---|---|\n`;
  for (const field of collectFields(schemas[name])) {
    dictionary += `| ${field.path} | ${field.type.replaceAll("|", "\\|")} | ${field.required ? "Yes" : "No"} | ${field.values} | ${field.description.replaceAll("|", "\\|")} |\n`;
  }
}
outputs["docs/data-model-fields.md"] = dictionary;
outputs["docs/DATA_MODEL.md"] = `# Data model\n\nThis document describes EasyTableOne v${appVersion}.\n\nThe diagram summarizes the pipeline contracts.\n\n![EasyTableOne data model](figures/data_model.svg)\n\nThe JSON Schema files define the published data contracts:\n\n${definitions.map(([name]) => `- [${name}](https://pharmaco-omicslab.github.io/easytableone/schemas/v${appVersion}/${name}.schema.json)`).join("\n")}\n\n## Field dictionary\n\nThe field dictionary below lists field paths, types, required status, allowed values, and descriptions.\n\n${dictionary.split("\n").slice(4).join("\n")}`;

function countFields(obj: any): { fieldCount: number; requiredCount: number } {
  const fields = collectFields(obj);
  return { fieldCount: fields.length, requiredCount: fields.filter((f) => f.required).length };
}
const stats = {
  appVersion,
  definitions: {
    fieldCount: "Named properties at the top level and one nested level, including properties of array elements and record values.",
    requiredCount: "Those counted properties listed as required in their immediate containing object; parent optionality is not inherited.",
  },
  objects: Object.fromEntries(definitions.map(([name]) => [name, countFields(schemas[name])])),
  columnTypes: [...ColumnTypeSchema.options],
  statisticalTests: { source: "StatisticalTestSchema", values: [...StatisticalTestSchema.options] },
  testMethods: { source: "TestMethodSchema", values: [...TestMethodSchema.options] },
  postHocMethods: [...PostHocSchema.shape.method.options],
  multiplicityCorrections: ["none", "bonferroni", "holm", "bh"],
  missingnessStrategies: ["drop_row", "drop_var", "flag", "impute_median", "impute_mode"],
  exportFormats: {
    manuscriptTable: ["DOCX", "XLSX", "CSV", "LaTeX"],
    otherOutputs: [...OTHER_EXPORTS.map((item) => item.label), ...BUNDLE_ONLY_EXPORTS.map((item) => item.label)],
  },
  journals: journalIds,
  rulesetFieldCount: countFields(schemas.JournalRuleset).fieldCount,
  zAnyOrUnknownFields: [
    "StatisticalResults.perVariable[].plotData (z.any): intentionally not traversed at runtime to avoid copying observation-level plotting arrays; its documented shape is exported separately and it is excluded from reproducibility records.",
    "ModelingResults.logistic.diagnostics (z.unknown values): retain method-specific worker diagnostics because keys and value shapes vary by fitting method; interface is Record<string, unknown>.",
  ],
};
outputs["docs/data-model-stats.json"] = `${JSON.stringify(stats, null, 2)}\n`;
return outputs;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")) as { version: string };
  const ruleset = JSON.parse(fs.readFileSync(path.join(root, "src/core/format/journal_rulesets.json"), "utf8"));
  const outputs = generateDataModelOutputs(pkg.version, ruleset.EasyTableOne_Ruleset.journals.map((j: { journal_id: string }) => j.journal_id));
  for (const [file, contents] of Object.entries(outputs)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), contents);
  }
}
