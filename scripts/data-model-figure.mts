import { z } from "zod";
import {
  AnalysisPlanSchema, DataFrameSchema, FormattedTableSchema, JournalRulesetSchema,
  SchemaSchema, StatisticalResultsSchema,
} from "../src/core/types/index.ts";
import { ModelingResultsSchema } from "../src/core/modeling/schemas.ts";
import { ReproducibilityRecordSchema } from "../src/core/export/reproducibilitySchema.ts";
import { dataModelType } from "./data-model-type.mts";

export const FIGURE_WIDTH = 960;
export const FIGURE_HEIGHT = 900;

// Two columns, five compact tiers; coordinates are SVG units at a 960 × 900 viewBox.
const boxes = [
  { name: "DataFrame", schema: DataFrameSchema, x: 60, y: 20, fields: [["columns", "Column [1..*]"], ["rows", "Cell [n×p]"], ["meta", "ParseMetadata"]] },
  { name: "Schema", schema: SchemaSchema, x: 60, y: 170, fields: [["columns", "SchemaColumn [1..*]"], ["dictionarySource", "string"], ["dictionaryFingerprint", "string"]] },
  { name: "AnalysisPlan", schema: AnalysisPlanSchema, x: 60, y: 320, fields: [["groupingVariable", "string"], ["includedVariables", "string [0..*]"], ["variableConfig", "VariableConfig [per variable]"], ["auditLog", "AuditEntry [0..*]"], ["multipleTestingCorrection", "string"], ["randomSeed", "number"]] },
  { name: "StatisticalResults", schema: StatisticalResultsSchema, x: 560, y: 320, fields: [["perVariable", "VariableResult [1..*]"], ["groups", "Group [1..*]"], ["totalN", "number"], ["computeMetadata", "ComputeMetadata"]] },
  { name: "JournalRuleset", schema: JournalRulesetSchema.shape.EasyTableOne_Ruleset, x: 560, y: 20, fields: [["version", "string"], ["journals", "JournalConfig [1..*]"], ["global_defaults", "GlobalDefaults"], ["review_policy", "ReviewPolicy"]] },
  { name: "FormattedTable", schema: FormattedTableSchema, x: 560, y: 530, fields: [["journal", "string"], ["title", "string"], ["header", "string [1..*]"], ["rows", "Row [0..*]"], ["footnotes", "Footnote [0..*]"], ["methodsParagraph", "string"]] },
  { name: "ModelingResults", schema: ModelingResultsSchema, x: 60, y: 560, fields: [["setup", "ModelingSetup"], ["logistic", "LogisticResult | null"], ["ml", "MlResult | null"], ["generatedAt", "string"]] },
  { name: "ReproducibilityRecord", schema: ReproducibilityRecordSchema, x: 560, y: 720, fields: [["analysisPlan", "AnalysisPlan"], ["schema", "Schema"], ["results", "StatisticalResults"], ["formattedTable", "FormattedTable"], ["modeling", "Modeling summary [0..1]"], ["generatedAt", "string"]] },
] as const;
// Each edge is a set of orthogonal paths. Branches within an edge form a bus.
// The sole arrows at the ends of buses identify their common destination.
const edges = [
  { id: "inference", sources: ["DataFrame"], target: "Schema", label: "inferred", labelAt: [240, 150], labelWidth: 76,
    paths: [{ points: [[240, 130], [240, 170]], arrow: true }] },
  { id: "plan", sources: ["Schema"], target: "AnalysisPlan", label: "configures", labelAt: [240, 300], labelWidth: 86,
    paths: [{ points: [[240, 280], [240, 320]], arrow: true }] },
  { id: "worker", sources: ["DataFrame", "AnalysisPlan"], target: "StatisticalResults", label: "computed in worker", labelAt: [615, 200], labelWidth: 142,
    paths: [{ points: [[415, 75], [530, 75], [530, 180], [530, 220], [530, 340], [560, 340]], arrow: true }, { points: [[415, 370], [560, 370]], arrow: true }] },
  { id: "modeling", sources: ["DataFrame", "Schema"], target: "ModelingResults", label: "optional modeling 0..1", labelAt: [130, 510], labelWidth: 158,
    paths: [{ points: [[60, 100], [40, 100], [40, 510], [220, 510]] }, { points: [[60, 220], [20, 220], [20, 530], [220, 530]] }, { points: [[220, 510], [220, 560]], arrow: true }] },
  { id: "statistics-format", sources: ["StatisticalResults"], target: "FormattedTable", label: "formatted into", labelAt: [745, 490], labelWidth: 108,
    paths: [{ points: [[740, 450], [740, 530]], arrow: true }] },
  { id: "journal-format", sources: ["JournalRuleset"], target: "FormattedTable", label: "styles", labelAt: [900, 490], labelWidth: 80,
    paths: [{ points: [[915, 85], [940, 85], [940, 470], [940, 510], [940, 615], [915, 615]], arrow: true }] },
  { id: "aggregate", sources: ["AnalysisPlan", "Schema", "StatisticalResults (aggregate only)", "FormattedTable", "ModelingResults (summary, 0..1)"], target: "ReproducibilityRecord", label: "aggregated into", labelAt: [500, 715], labelWidth: 112,
    extraLabels: [{ text: "0..1", at: [458, 635], width: 42 }],
    paths: [{ points: [[415, 220], [500, 220]] }, { points: [[560, 410], [500, 410]] }, { points: [[415, 465], [500, 465]] }, { points: [[560, 675], [500, 675]] }, { points: [[415, 635], [500, 635]] }, { points: [[500, 220], [500, 700], [500, 730], [500, 770], [560, 770]], arrow: true }] },
] as const;
const auxiliarySources: readonly { name: string; x: number; y: number }[] = [];

function escape(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function figureSource(): string {
  const lines = boxes.map((box) => {
    const properties = (z.toJSONSchema(box.schema, { io: "input", target: "draft-2020-12" }) as any).properties;
    const fields = box.fields.map(([field, type]) => {
      if (!(field in properties)) throw new Error(`Missing ${box.name}.${field} from schema`);
      const node = properties[field];
      const inferred = dataModelType(node);
      const displayType = ["string", "number", "integer", "boolean"].includes(inferred) ? inferred : type;
      return { field, type: displayType };
    });
    return { name: box.name, x: box.x, y: box.y, width: 355, height: 50 + fields.length * 20, fields };
  });
  return `${JSON.stringify({ canvas: { width: FIGURE_WIDTH, height: FIGURE_HEIGHT }, boxes: lines, edges, auxiliarySources }, null, 2)}\n`;
}

export function figureSvg(): string {
  const source = JSON.parse(figureSource()) as {
    boxes: Array<{ name: string; x: number; y: number; width: number; height: number; fields: Array<{ field: string; type: string }> }>;
    auxiliarySources: Array<{ name: string; x: number; y: number }>;
    canvas: { width: number; height: number };
  };
  const nodes = source.boxes.map(({ name, x, y, width, height, fields }) => {
    const entries = fields.map(({ field, type }, index) => `<text x="${x + 10}" y="${y + 50 + index * 20}">${escape(`${field}: ${type}`)}</text>`).join("\n");
    return `<g data-box="${name}"><rect x="${x}" y="${y}" width="${width}" height="${height}" rx="5" fill="white" stroke="#34495e" stroke-width="2"/><text x="${x + 10}" y="${y + 25}" font-weight="bold">${name}</text><line x1="${x}" y1="${y + 33}" x2="${x + width}" y2="${y + 33}" stroke="#34495e"/>${entries}</g>`;
  }).join("\n");
  const connections = edges.map((edge) => {
    const paths = edge.paths.map((path) => {
      const points = path.points.map(([x, y]) => `${x},${y}`).join(" ");
      return `<polyline data-edge-path="${edge.id}" data-edge-target="${edge.target}" points="${points}" fill="none" stroke="#34495e" stroke-width="2"${"arrow" in path && path.arrow ? ' marker-end="url(#arrow)"' : ""}/>`;
    }).join("\n");
    const labelSpecs = [{ text: edge.label, at: edge.labelAt, width: edge.labelWidth }, ...("extraLabels" in edge ? edge.extraLabels : [])];
    const label = labelSpecs.map(({ text, at: [x, y], width }) => `<g data-edge-label="${edge.id}"><rect x="${x - width / 2}" y="${y - 10}" width="${width}" height="20" rx="2" fill="white"/><text x="${x}" y="${y + 5}" text-anchor="middle" font-size="15">${escape(text)}</text></g>`).join("\n");
    return { paths, label };
  });
  const sourceLabels = source.auxiliarySources.map(({ name, x, y }) => `<text x="${x}" y="${y}" text-anchor="end" font-size="15">${escape(name)}</text>`).join("\n");
  const { width, height } = source.canvas;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="white"/><defs><marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="#34495e"/></marker></defs><g font-family="Arial, Helvetica, sans-serif" font-size="16" fill="#111">${connections.map((edge) => edge.paths).join("\n")}${nodes}${connections.map((edge) => edge.label).join("\n")}${sourceLabels}</g></svg>\n`;
}
