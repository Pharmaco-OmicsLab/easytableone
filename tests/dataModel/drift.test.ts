import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { assertPropertyDescriptions, generateDataModelOutputs } from "../../scripts/export-data-model.mts";
import { figureSource } from "../../scripts/data-model-figure.mts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

describe("generated data-model artefacts", () => {
  it("rejects an undescribed nested schema field", () => {
    expect(() => assertPropertyDescriptions({ properties: { outer: { description: "Outer value.", items: { properties: { inner: { type: "string" } } } } } })).toThrow("Missing schema description");
  });
  it("match regeneration from the Zod schemas", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    const rules = JSON.parse(fs.readFileSync(path.join(root, "src/core/format/journal_rulesets.json"), "utf8"));
    const outputs = generateDataModelOutputs(pkg.version, rules.EasyTableOne_Ruleset.journals.map((j: { journal_id: string }) => j.journal_id));
    expect(outputs["docs/data-model-fields.md"]).toContain("| userOverrides.rulesetDefault | JSONValue |");
    expect(outputs["docs/data-model-fields.md"]).toContain("| userOverrides.overrideValue | JSONValue |");
    expect(outputs["docs/data-model-fields.md"]).toContain("| auditLog.details | record<string, JSONValue> |");
    outputs["docs/figures/data_model.json"] = figureSource();
    for (const [file, expected] of Object.entries(outputs)) {
      expect(fs.readFileSync(path.join(root, file), "utf8"), `${file}: run pnpm data-model:export or data-model:diagram`).toBe(expected);
    }
  });
});
