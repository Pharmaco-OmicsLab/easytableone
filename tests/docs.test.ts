import { readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { isPublicPath } from "../scripts/mirror-check.mjs";
import { generateReproducibilityJson } from "../src/core/export/reproducibilityJson";
import { formatTable, journalRulesets } from "../src/core/format/formatTable";
import { dummyPlan, dummySchema, mockStats } from "./format/mockStats";

const root = process.cwd();
const read = (path: string) => readFileSync(resolve(root, path), "utf8");
const ignoredDirs = new Set(["node_modules", "dist", "dist-ssr", ".git", ".pnpm-store", ".cache", ".tmp", ".tmp-vitest", ".agents", ".claude", ".cursor", ".gemini", "docs/api", "_materials", "test-results", "bench-data", "tmp", "mockups", "logs"]);
function publicMarkdownFiles(directory = root): string[] {
  return readdirSync(directory).flatMap((name) => {
    const absolute = resolve(directory, name);
    const relative = absolute.slice(root.length + 1).replaceAll("\\", "/");
    if (statSync(absolute).isDirectory()) return ignoredDirs.has(relative) || [...ignoredDirs].some((ignored) => relative.startsWith(`${ignored}/`)) ? [] : publicMarkdownFiles(absolute);
    return relative.endsWith(".md") && isPublicPath(relative) ? [relative] : [];
  });
}

describe("public documentation consistency", () => {
  it("uses the app release version in every guide and example", () => {
    const pkg = JSON.parse(read("package.json")) as { version: string };
    for (const name of readdirSync(resolve(root, "docs")).filter((file) => file.endsWith(".md") && file !== "data-model-fields.md" && file !== "RELEASE_NOTES.md")) {
      const lines = read(`docs/${name}`).split(/\r?\n/);
      expect(lines.filter((line) => line.trim())[1], name).toBe(`This document describes EasyTableOne v${pkg.version}.`);
    }
    const publicDocs = publicMarkdownFiles().filter((file) => file.startsWith("docs/"));
    const matches = publicDocs.flatMap((file) => [...read(file).matchAll(/"appVersion"\s*:\s*"([^"]+)"/g)].map((match) => ({ file, version: match[1] })));
    expect(matches.some(({ file }) => file === "docs/REPRODUCIBILITY_JSON.md")).toBe(true);
    for (const match of matches) expect(match.version, match.file).toBe(pkg.version);
    const dataModel = read("docs/DATA_MODEL.md");
    expect(dataModel).toContain(`This document describes EasyTableOne v${pkg.version}.`);
    expect(dataModel).toContain(`https://pharmaco-omicslab.github.io/easytableone/schemas/v${pkg.version}/Schema.schema.json`);
    expect(read("docs/data-model-fields.md").split(/\r?\n/)[2]).toBe(`This document describes EasyTableOne v${pkg.version}.`);
    expect(read("docs/RELEASE_NOTES.md").split(/\r?\n/).filter((line) => line.trim())[1]).toBe(`This document describes EasyTableOne v${pkg.version}.`);
  });

  it("keeps public markdown free of internal project labels", () => {
    const patterns = [/Phase\s+\d/i, /Round\s+\d/i, /Session\s+\d/i, /\bD\d{2,3}\b/, /v3\.[2-9]\d/];
    for (const file of publicMarkdownFiles()) {
      for (const pattern of patterns) expect(read(file), file).not.toMatch(pattern);
    }
  });

  it("documents exactly the top-level reproducibility keys the generator can emit", () => {
    const formattedTable = formatTable(mockStats, "NEJM", dummyPlan, dummySchema, "3.40.0-test");
    const output = JSON.parse(generateReproducibilityJson({
      plan: {
        ...dummyPlan,
        userOverrides: { pValueThreshold: "<0.001" },
        testOverrides: [{ variable: "Age", method: "welch_t_test", timestamp: "2026-10-11T00:00:00.000Z" }],
      },
      schema: dummySchema,
      results: mockStats,
      formattedTable,
      appVersion: "3.40.0-test",
      timestamp: "2026-10-11T00:00:00.000Z",
      inputDataHash: "opt-in-hash",
      modelingResults: {
        setup: { outcome: "outcome", predictors: [], seed: 1, imputation: { policy: "complete_case", m: 1 } },
        logistic: null,
        ml: { models: [], comparison: [], folds: { nSplits: 0, nRepeats: 0, seed: 1 } },
      } as never,
    }));
    const fenced = read("docs/REPRODUCIBILITY_JSON.md").match(/```text\s*([\s\S]*?)```/)?.[1];
    expect(fenced).toBeDefined();
    const documented = fenced!.split(/\r?\n/).map((line) => line.trim().replace(/\s+\(optional\)$/, "")).filter(Boolean).sort();
    expect(documented).toEqual(Object.keys(output).sort());
    expect(output.rulesetProvenance).toEqual(
      journalRulesets.EasyTableOne_Ruleset.journals.find((journal) => journal.journal_id === formattedTable.journal)?.provenance,
    );
  });

  it("keeps every statistical-reference file:line citation within its source file", () => {
    const doc = read("docs/STATISTICAL_REFERENCE.md");
    for (const match of doc.matchAll(/`([^`]+):(\d+)`/g)) {
      const [, path, rawLine] = match;
      const sourceLines = read(path).split(/\r?\n/).length;
      expect(sourceLines, `${path}:${rawLine}`).toBeGreaterThanOrEqual(Number(rawLine));
    }
  });

  it("uses only package scripts that exist and lists README thresholds in the reference", () => {
    const pkg = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
    const devDoc = read("docs/DEVELOPING.md");
    for (const match of devDoc.matchAll(/^\| `pnpm ([^` ]+)/gm)) {
      expect(pkg.scripts, `pnpm ${match[1]}`).toHaveProperty(match[1]);
    }
    const statistics = read("docs/STATISTICAL_REFERENCE.md");
    for (const threshold of ["20%", "30%", "50,000", "150,000", "2000"]) {
      expect(statistics).toContain(threshold);
    }
  });
});
