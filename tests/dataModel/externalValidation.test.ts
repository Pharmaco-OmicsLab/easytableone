import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { dummyPlan, dummySchema, mockStats } from "../format/mockStats";
import { formatTable } from "../../src/core/format/formatTable";
import { generateReproducibilityJson } from "../../src/core/export/reproducibilityJson";
import { ReproducibilityRecordSchema } from "../../src/core/export/reproducibilitySchema";
import { useStore } from "../../src/store";

const require = createRequire(import.meta.url);
const Ajv2020 = require("ajv/dist/2020.js").default;
const addFormats = require("ajv-formats").default;
const readJson = (file: string) => JSON.parse(readFileSync(resolve(process.cwd(), file), "utf8"));

describe("independent JSON Schema validation", () => {
  it("exports a real cleanup with its nested recode intact", () => {
    useStore.setState({ data: { columns: [{ name: "group" }], rows: [["A"], [" A "]], meta: { sourceFile: "test.csv" } } as any, schema: { columns: [{ name: "group", inferredType: "binary", confirmedType: "binary", cardinalityTier: "ok" }] }, auditLog: [], dataQualityRecords: [] });
    useStore.getState().applyPolishFinding({ detectorId: "whitespace_inconsistency", category: "beautify", variable: "group", title: "Whitespace", affectedCount: 1, variants: ["A", " A "], sampleRows: [2], confidence: "high" }, "A");
    const auditLog = useStore.getState().auditLog;
    expect(auditLog[0].details?.recode).toEqual({ kind: "replace", column: "group", mapping: { " A ": "A" } });
    const plan = { ...dummyPlan, auditLog };
    const formattedTable = formatTable(mockStats, "NEJM", plan, dummySchema, "3.19.3");
    const record = JSON.parse(generateReproducibilityJson({ plan, schema: dummySchema, results: mockStats, formattedTable, appVersion: "3.19.3" }));
    expect(ReproducibilityRecordSchema.safeParse(record).success).toBe(true);
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    addFormats(ajv);
    const validate = ajv.compile(readJson("schemas/ReproducibilityRecord.schema.json"));
    expect(validate(record), JSON.stringify(validate.errors)).toBe(true);
    expect(record.analysisPlan.auditLog[0].details.recode).toEqual(auditLog[0].details?.recode);
  });
  it("validates the journal ruleset and generated records with and without modeling", () => {
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    addFormats(ajv);
    const ruleset = ajv.compile(readJson("schemas/JournalRuleset.schema.json"));
    expect(ruleset(readJson("src/core/format/journal_rulesets.json")), JSON.stringify(ruleset.errors)).toBe(true);

    const table = formatTable(mockStats, "NEJM", dummyPlan, dummySchema, "3.19.3");
    const args = { plan: dummyPlan, schema: dummySchema, results: mockStats, formattedTable: table, appVersion: "3.19.3", timestamp: "2026-11-27T00:00:00.000Z" };
    const modeling = {
      schemaFingerprint: "fixture",
      generatedAt: args.timestamp,
      setup: { outcome: "outcome", predictors: [], referenceLevels: {}, imputation: { policy: "complete_case", m: 1 }, goal: "adjust", seed: 42, model: "ridge", lambdaRule: "lambda_1se", validationB: 0, ciBootstrapB: 0, fastMode: true },
      logistic: {
        model: "ridge", lambda: 0.1,
        adjusted: [{ label: "age", ciMethod: "bootstrap", selectionFrequency: 1 }],
        regime: { n: 20, events: 10, nonevents: 10, p: 1, epv: 10 },
        validation: { aucCorrected: 0.8, calibrationSlope: 1, calibrationIntercept: 0, brier: 0.2 },
      },
      ml: {
        models: [{ name: "Ridge", hyperparameters: { alpha: 1 } }],
        comparison: [{ model: "Ridge", auc: { mean: 0.8, sd: 0.1 }, sens: { mean: 0.7, sd: 0.1 }, spec: { mean: 0.8, sd: 0.1 }, balacc: { mean: 0.75, sd: 0.1 } }],
        folds: { nSplits: 5, nRepeats: 3, seed: 42 }, warnings: [],
      },
    } as const;
    const validate = ajv.compile(readJson("schemas/ReproducibilityRecord.schema.json"));
    for (const record of [JSON.parse(generateReproducibilityJson(args)), JSON.parse(generateReproducibilityJson({ ...args, modelingResults: modeling as any }))]) {
      expect(validate(record), JSON.stringify(validate.errors)).toBe(true);
      expect(validate({ ...record, unexpected: true })).toBe(false);
    }
    const record = JSON.parse(generateReproducibilityJson({ ...args, modelingResults: modeling as any }));
    for (const candidate of [
      { ...record, analysisPlan: { ...record.analysisPlan, futureField: "kept" } },
      { ...record, analysisPlan: (({ researchPopulation, studyDesign, unitSystem, ...rest }) => rest)(record.analysisPlan) },
    ]) {
      expect(validate(candidate), JSON.stringify(validate.errors)).toBe(ReproducibilityRecordSchema.safeParse(candidate).success);
      expect(validate(candidate), JSON.stringify(validate.errors)).toBe(true);
    }
    const withPlot = structuredClone(record);
    withPlot.results.perVariable[0].plotData = { raw: [] };
    expect(ReproducibilityRecordSchema.safeParse(withPlot).success).toBe(false);
    expect(validate(withPlot)).toBe(false);
    const malformed = structuredClone(record);
    malformed.modeling.ml.folds.nSplits = "five";
    expect(ReproducibilityRecordSchema.safeParse(malformed).success).toBe(false);
    expect(validate(malformed)).toBe(false);
    const malformedLogistic = structuredClone(record);
    malformedLogistic.modeling.validationPerformance.aucCorrected = "bad";
    expect(ReproducibilityRecordSchema.safeParse(malformedLogistic).success).toBe(false);
    expect(validate(malformedLogistic)).toBe(false);
  });
});
