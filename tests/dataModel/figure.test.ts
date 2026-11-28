import { describe, expect, it } from "vitest";
import { figureSource, figureSvg } from "../../scripts/data-model-figure.mts";
import { assessFigureGeometry, assessFigureText, extractFigureGeometry } from "../../scripts/figure-measurement.mts";

describe("data model figure", () => {
  it("uses eight boxes with no more than seven fields", () => {
    const { boxes } = JSON.parse(figureSource());
    expect(boxes).toHaveLength(8);
    expect(boxes.every((box: any) => box.fields.length <= 7)).toBe(true);
    expect(figureSvg()).toContain('viewBox="0 0 960 900"');
  });

  it("keeps generated routes on the page, near labels, clear of boxes and within crossing and spacing limits", () => {
    const { segments, labels, boxes, arrows } = extractFigureGeometry(figureSvg());
    const result = assessFigureGeometry(960, 900, segments, labels, boxes, arrows);
    expect(result.errors).toEqual([]);
    expect(result.crossings).toBe(1);
    expect(result.heightCm).toBeLessThanOrEqual(16);
    expect(arrows).toHaveLength(8);
    expect(labels.map((label) => label.label)).toEqual([
      "inferred", "configures", "computed in worker", "optional modeling 0..1", "formatted into", "styles", "aggregated into", "0..1",
    ]);
    const diagram = new DOMParser().parseFromString(figureSvg(), "image/svg+xml");
    expect(Array.from(diagram.querySelectorAll("g[data-edge-label] rect")).every((rect) => rect.getAttribute("fill") === "white")).toBe(true);
    const { edges } = JSON.parse(figureSource());
    expect(edges.map((edge: any) => [edge.sources, edge.target])).toEqual([
      [["DataFrame"], "Schema"],
      [["Schema"], "AnalysisPlan"],
      [["DataFrame", "AnalysisPlan"], "StatisticalResults"],
      [["DataFrame", "Schema"], "ModelingResults"],
      [["StatisticalResults"], "FormattedTable"],
      [["JournalRuleset"], "FormattedTable"],
      [["AnalysisPlan", "Schema", "StatisticalResults (aggregate only)", "FormattedTable", "ModelingResults (summary, 0..1)"], "ReproducibilityRecord"],
    ]);
  });

  it("rejects more than two clean crossings and an arrow that misses its destination", () => {
    const segments = [
      { edge: "horizontal", start: { x: 0, y: 50 }, end: { x: 100, y: 50 } },
      ...[20, 50, 80].map((x) => ({ edge: `vertical-${x}`, start: { x, y: 0 }, end: { x, y: 100 } })),
    ];
    const result = assessFigureGeometry(960, 855, segments, [], [{ name: "target", x: 200, y: 200, width: 50, height: 50 }], [
      { edge: "horizontal", target: "target", point: { x: 100, y: 50 } },
    ]);
    expect(result.crossings).toBe(3);
    expect(result.errors.some((error) => error.includes("3 edge crossings"))).toBe(true);
    expect(result.errors.some((error) => error.includes("does not touch"))).toBe(true);
  });

  it("detects detached labels, close parallel routes and an edge through a box", () => {
    const result = assessFigureGeometry(960, 855, [
      { edge: "a", start: { x: 0, y: 10 }, end: { x: 100, y: 10 } },
      { edge: "b", start: { x: 0, y: 20 }, end: { x: 100, y: 20 } },
    ], [{ edge: "a", x: 0, y: 100, width: 10, height: 10, label: "detached" }], [
      { name: "box", x: 40, y: 0, width: 20, height: 30 },
    ]);
    expect(result.errors.some((error) => error.includes("4 mm"))).toBe(true);
    expect(result.errors.some((error) => error.includes("3 mm"))).toBe(true);
    expect(result.errors.some((error) => error.includes("passes through"))).toBe(true);
  });

  it("rejects labels and arrowheads inside the 2 mm margin", () => {
    const result = assessFigureGeometry(960, 900, [], [
      { edge: "edge", x: 2, y: 50, width: 20, height: 20, label: "near edge" },
    ], [], [{ edge: "edge", target: "missing", point: { x: 955, y: 400 } }]);
    expect(result.errors.filter((error) => error.includes("2 mm canvas margin"))).toHaveLength(2);
  });

  it("detects small and overlapping text boxes", () => {
    const result = assessFigureText(960, [
      { x: 0, y: 0, width: 20, height: 10, label: "small" },
      { x: 5, y: 5, width: 20, height: 16, label: "overlap" },
    ]);
    expect(result.minPt).toBeLessThan(7);
    expect(result.overlaps).toEqual(["small / overlap"]);
  });
});
