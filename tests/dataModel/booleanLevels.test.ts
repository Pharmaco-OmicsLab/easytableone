import * as XLSX from "xlsx";
import { describe, expect, it, vi } from "vitest";
import { parseXLSXSheet } from "../../src/core/parser/xlsx";
import { inferSchema } from "../../src/core/schema/inference";
import { runTable1 } from "../../src/core/stats/runTable1";
import { formatTable } from "../../src/core/format/formatTable";
import { generateReproducibilityJson } from "../../src/core/export/reproducibilityJson";
import { useStore } from "../../src/store";
import { pyodideClient } from "../../src/workers/pyodide.client";

vi.mock("../../src/workers/pyodide.client", () => ({ pyodideClient: { isReady: vi.fn(async () => true), call: vi.fn() } }));

describe("boolean XLSX levels", () => {
  it("preserves TRUE/FALSE through inference, store, plan, worker call, formatting and export", async () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["group", "flag"], [true, false], [false, true], [true, true]]), "Data");
    const data = parseXLSXSheet(workbook, "Data", 0, "test.xlsx");
    const schema = { columns: inferSchema(data) };
    expect(schema.columns.find((column) => column.name === "flag")?.levels?.map((level) => level.code)).toEqual([false, true]);
    expect(useStore.getState().setSchema(schema)).toBe(true);
    const plan = { rulesetVersion: "1", appVersion: "test", researchPopulation: "adult", studyDesign: "unspecified", unitSystem: "metric", groupingVariable: "group", includedVariables: ["flag"], variableConfig: { flag: { label: "Flag", treatAs: "binary", referenceLevel: false, displayLevel: false, levelOrder: [false, true], missingness: "drop_row" } }, showSMD: false, showPValue: true, multipleTestingCorrection: "none", randomSeed: 42, auditLog: [] } as const;
    const results = { perVariable: [{ variable: "flag", summaryByGroup: { True: { n: 2, counts: { True: 1, False: 1 }, percentages: { True: 50, False: 50 } }, False: { n: 1, counts: { True: 1 }, percentages: { True: 100 } } }, overallSummary: { n: 3, counts: { True: 2, False: 1 }, percentages: { True: 66.7, False: 33.3 } }, test: { name: "Fisher's exact", statistic: null, pValue: 1 }, notes: [] }], groups: [{ name: "True", n: 2 }, { name: "False", n: 1 }], totalN: 3, computeMetadata: { libVersions: {}, seed: 42 } };
    vi.mocked(pyodideClient.call).mockResolvedValue(JSON.stringify(results));
    const computed = await runTable1(data, plan as any);
    const workerPlan = JSON.parse(vi.mocked(pyodideClient.call).mock.calls[0][1][1] as string);
    expect(workerPlan.variableConfig.flag.referenceLevel).toBe(false);
    const formattedTable = formatTable(computed, "NEJM", plan as any, schema, "test");
    expect(JSON.stringify(formattedTable.rows)).toContain("1 (50");
    const exported = JSON.parse(generateReproducibilityJson({ plan: plan as any, schema, results: computed, formattedTable, appVersion: "test" }));
    expect(exported.schema.columns.find((column: any) => column.name === "flag").levels.map((level: any) => level.code)).toEqual([false, true]);
    expect(exported.analysisPlan.variableConfig.flag.levelOrder).toEqual([false, true]);
  });
});
