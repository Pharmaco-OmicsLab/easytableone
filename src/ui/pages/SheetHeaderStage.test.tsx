import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useStore } from "../../store";

const xlsxMocks = vi.hoisted(() => ({
  read: vi.fn(),
  sheetToJson: vi.fn(),
  parseXLSXSheet: vi.fn(),
}));

vi.mock("xlsx", () => ({
  read: xlsxMocks.read,
  utils: { sheet_to_json: xlsxMocks.sheetToJson },
}));

vi.mock("../../core/parser/xlsx", () => ({
  enumerateSheets: vi.fn(),
  parseXLSXSheet: xlsxMocks.parseXLSXSheet,
}));

import SheetHeaderStage from "./SheetHeaderStage";

describe("SheetHeaderStage row limit", () => {
  beforeEach(() => {
    const file = new File([""], "large.xlsx");
    Object.defineProperty(file, "arrayBuffer", { value: async () => new ArrayBuffer(0) });
    useStore.setState({
      stage: 2,
      file,
      sheets: [{ name: "Data", rowCount: 100_002, colCount: 1, isLikelyDictionary: false }],
      selectedSheet: "Data",
      headerRowIndex: 0,
      data: null,
      error: null,
    } as any);
    xlsxMocks.read.mockReset().mockReturnValue({ Sheets: { Data: {} } });
    xlsxMocks.sheetToJson.mockReset().mockReturnValue([
      ["id"],
      ...Array.from({ length: 100_001 }, (_, index) => [index + 1]),
    ]);
    xlsxMocks.parseXLSXSheet.mockReset();
  });

  it("rejects an oversized sheet before parsing or storing it", async () => {
    render(<SheetHeaderStage />);

    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("100,001 data rows"));
    const confirm = screen.getByTestId("header-row-confirm") as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(useStore.getState().data).toBeNull();
    expect(xlsxMocks.parseXLSXSheet).not.toHaveBeenCalled();
    fireEvent.click(confirm);
    expect(useStore.getState().stage).toBe(2);
  });

  it("changes the selected header through row buttons and the stepper", async () => {
    useStore.setState({
      stage: 2,
      file: new File([""], "small.xlsx"),
      sheets: [{ name: "Data", rowCount: 3, colCount: 2, isLikelyDictionary: false }],
      selectedSheet: "Data",
      headerRowIndex: 0,
      data: null,
      error: null,
    } as any);
    xlsxMocks.read.mockReturnValue({ Sheets: { Data: {} } });
    xlsxMocks.sheetToJson.mockReturnValue([["Report title", ""], ["arm", "age"], ["A", 34]]);
    render(<SheetHeaderStage embedded />);
    const rowTwo = await screen.findByRole("button", { name: "Use row 2 as header" });
    fireEvent.click(rowTwo);
    expect(useStore.getState().headerRowIndex).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Next row" }));
    expect(useStore.getState().headerRowIndex).toBe(2);
    expect(screen.getByTestId("header-row-selector").textContent).toBe("3");
  });

  it("keeps dataset history when confirming the loaded sheet and header again", async () => {
    const file = new File(["workbook"], "same.xlsx", { lastModified: 123 });
    useStore.setState({
      stage: 2,
      file,
      sheets: [{ name: "Data", rowCount: 2, colCount: 1, isLikelyDictionary: false }],
      selectedSheet: "Data",
      headerRowIndex: 0,
      loadedDatasetKey: `${file.name}|${file.size}|${file.lastModified}|Data|0`,
      data: null,
      auditLog: [{ timestamp: "t", action: "current", details: {} }],
      dataQualityRecords: [{ id: "current" } as any],
      dismissedPolishFindings: new Set(["current"]),
      plan: { includedVariables: ["id"], variableConfig: { id: { displayLevel: "1" } } } as any,
      outlierActions: { id: [{ rowIndex: 0, action: "exclude" }] },
      error: null,
    } as any);
    xlsxMocks.read.mockReturnValue({ Sheets: { Data: {} } });
    xlsxMocks.sheetToJson.mockReturnValue([["id"], [1]]);
    xlsxMocks.parseXLSXSheet.mockReturnValue({ columns: [{ name: "id" }], rows: [[1]], meta: {} });

    render(<SheetHeaderStage embedded />);
    fireEvent.click(await screen.findByTestId("header-row-confirm"));

    await waitFor(() => expect(useStore.getState().stage).toBe(3));
    expect(useStore.getState().auditLog).toHaveLength(1);
    expect(useStore.getState().dataQualityRecords).toHaveLength(1);
    expect(useStore.getState().dismissedPolishFindings).toEqual(new Set(["current"]));
    expect(useStore.getState().plan?.includedVariables).toEqual(["id"]);
    expect(useStore.getState().outlierActions.id).toEqual([{ rowIndex: 0, action: "exclude" }]);
  });

  it("resets dataset history when confirming a different sheet", async () => {
    const file = new File(["workbook"], "same.xlsx", { lastModified: 123 });
    useStore.setState({
      stage: 2,
      file,
      sheets: [
        { name: "Data", rowCount: 2, colCount: 1, isLikelyDictionary: false },
        { name: "Other", rowCount: 2, colCount: 1, isLikelyDictionary: false },
      ],
      selectedSheet: "Other",
      headerRowIndex: 1,
      loadedDatasetKey: `${file.name}|${file.size}|${file.lastModified}|Data|0`,
      data: null,
      auditLog: [{ timestamp: "t", action: "old", details: {} }],
      dataQualityRecords: [{ id: "old" } as any],
      dismissedPolishFindings: new Set(["old"]),
      error: null,
    } as any);
    xlsxMocks.read.mockReturnValue({ Sheets: { Data: {}, Other: {} } });
    xlsxMocks.sheetToJson.mockReturnValue([["id"], [1]]);
    xlsxMocks.parseXLSXSheet.mockReturnValue({ columns: [{ name: "id" }], rows: [[1]], meta: {} });

    render(<SheetHeaderStage embedded />);
    fireEvent.click(await screen.findByTestId("header-row-confirm"));

    await waitFor(() => expect(useStore.getState().stage).toBe(3));
    expect(useStore.getState().auditLog).toEqual([]);
    expect(useStore.getState().dataQualityRecords).toEqual([]);
    expect(useStore.getState().dismissedPolishFindings).toEqual(new Set());
    expect(useStore.getState().headerRowIndex).toBe(1);
    expect(useStore.getState().selectedSheet).toBe("Other");
    expect(useStore.getState().sheets.map((sheet) => sheet.name)).toEqual(["Data", "Other"]);
    expect(useStore.getState().data).not.toBeNull();
    expect(useStore.getState().loadedDatasetKey).toBe(`${file.name}|${file.size}|${file.lastModified}|Other|1`);
  });
});
