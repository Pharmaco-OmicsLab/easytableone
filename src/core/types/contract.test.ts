import { describe, expect, it } from "vitest";
import { z } from "zod";
import { assertContract, ContractViolationError } from "./contract";
import { AnalysisPlanSchema, FormattedTableSchema, JournalRulesetSchema, SchemaSchema, StatisticalResultsSchema } from "./index";
import { journalRulesets } from "../format/formatTable";
import { LogisticResultSchema } from "../modeling/schemas";
import { ReproducibilityRecordSchema } from "../export/reproducibilitySchema";

describe("assertContract", () => {
  it("returns parsed values and names malformed contracts with issue paths", () => {
    expect(assertContract(z.object({ count: z.number() }), { count: 2 }, "Example")).toEqual({ count: 2 });
    try {
      assertContract(z.object({ count: z.number() }), { count: "bad" }, "Example");
      throw new Error("expected contract failure");
    } catch (error) {
      expect(error).toBeInstanceOf(ContractViolationError);
      expect((error as Error).message).toContain("Internal consistency check failed (Example)");
      expect((error as Error).message).toContain("count:");
    }
  });

  it("preserves extra keys on validated values", () => {
    const plan = { groupingVariable: "group", futurePlanField: { kept: true } };
    const value = assertContract(z.object({ groupingVariable: z.string() }), plan, "AnalysisPlan");
    expect(value).toBe(plan);
    expect(value).toHaveProperty("futurePlanField.kept", true);
  });

  it("reports the named pipeline contract for malformed boundary objects", () => {
    const badRuleset = structuredClone(journalRulesets);
    badRuleset.EasyTableOne_Ruleset.journals[0].p_value_formatting.threshold_low = "p";
    const cases: Array<[z.ZodType, unknown, string]> = [
      [JournalRulesetSchema, badRuleset, "JournalRuleset"],
      [SchemaSchema, { columns: [{ name: "x" }] }, "Schema"],
      [AnalysisPlanSchema, { rulesetVersion: "1", appVersion: "1", includedVariables: [] }, "AnalysisPlan"],
      [StatisticalResultsSchema, { perVariable: [] }, "StatisticalResults"],
      [LogisticResultSchema, { model: "ridge", diagnostics: {}, validation: null }, "ModelingResults.LogisticResult"],
      [FormattedTableSchema, { journal: "NEJM", rulesetVersion: "1", title: "t", header: [], rows: [{ indent: 0 }], footnotes: [], methodsParagraph: "" }, "FormattedTable"],
      [ReproducibilityRecordSchema, { unexpected: true }, "ReproducibilityRecord"],
    ];
    for (const [schema, value, name] of cases) {
      expect(() => assertContract(schema, value, name)).toThrow(`Internal consistency check failed (${name})`);
    }
  });
});
