import { describe, expect, it, vi } from "vitest";
import { pyodideClient } from "../../workers/pyodide.client";
import { recomputeVariable, recomputeVariableWithAdjustments } from "./runTable1";
import { ContractViolationError } from "../types/contract";

vi.mock("../../workers/pyodide.client", () => ({ pyodideClient: { isReady: vi.fn(async () => true), call: vi.fn(async () => JSON.stringify({ variable: "x" })) } }));

describe("recomputation contract", () => {
  it("rejects malformed worker responses in both recomputation functions", async () => {
    const plan = { rulesetVersion: "1", appVersion: "1", groupingVariable: "g", includedVariables: [], variableConfig: {}, showSMD: false, showPValue: true, multipleTestingCorrection: "none", randomSeed: 42, auditLog: [] } as any;
    const data = { columns: [], rows: [] } as any;
    const results = { perVariable: [] } as any;
    await expect(recomputeVariable(data, plan, results, "x")).rejects.toBeInstanceOf(ContractViolationError);
    await expect(recomputeVariableWithAdjustments(data, plan, results, "x")).rejects.toBeInstanceOf(ContractViolationError);
    expect(pyodideClient.call).toHaveBeenCalledTimes(2);
  });
});
