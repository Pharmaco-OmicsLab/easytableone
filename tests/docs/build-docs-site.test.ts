import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { collectTaggedSchemas, isFatalTypeDocWarning } from "../../scripts/build-docs-site.mjs";

describe("TypeDoc project-document warning classification", () => {
  it.each([
    "The glob docs/MISSING.md did not match any files",
    "docs/ARCHITECTURE.md links to DATA_MODEL.md#missing, but the anchor does not exist. You may have meant: #data-model",
    "The relative path figures/missing.svg is not a file and will not be copied to the output directory",
    "media file figures/missing.svg not found",
  ])("fails on project document warning: %s", (warning) => expect(isFatalTypeDocWarning(warning)).toBe(true));

  it.each([
    "Foo (Function), defined in src/foo.ts, does not have any documentation",
    "Could not highlight code block, language mermaid is not supported",
    "Foo, defined in src/foo.ts, is referenced by docs/guide.md but not included in the documentation",
  ])("allows informational warning: %s", (warning) => expect(isFatalTypeDocWarning(warning)).toBe(false));
});

describe("release schema collection", () => {
  it("copies schemas from earlier tags, skips the current release and tags without schemas", () => {
    const calls: string[][] = [];
    const runner = (_command: string, args: string[]) => {
      calls.push(args);
      const key = args.join(" ");
      if (key === "tag --list v*") return { status: 0, stdout: "v3.18.0\nv3.19.3\nv3.20.0\n" };
      if (key.startsWith("ls-tree ")) {
        if (key.includes("v3.18.0")) return { status: 0, stdout: "README.md\n" };
        if (key.includes("v3.19.3")) return { status: 0, stdout: "schemas/Schema.schema.json\n" };
        return { status: 0, stdout: "schemas/Schema.schema.json\nschemas/Other.schema.json\n" };
      }
      return { status: 0, stdout: Buffer.from("old schema") };
    };
    const releases = collectTaggedSchemas(process.cwd(), "3.20.0", runner);
    expect(releases.map(({ tag, files }) => [tag, files.map(({ name }) => name)])).toEqual([["v3.19.3", ["Schema.schema.json"]]]);
    expect(releases[0].files[0].content.toString()).toBe("old schema");
    expect(calls.some((args) => args.join(" ").includes("v3.20.0"))).toBe(false);
  });

  it("fails when git cannot enumerate release tags", () => {
    expect(() => collectTaggedSchemas(process.cwd(), "3.20.0", () => ({ status: 128, stderr: "fatal: not a git repository" })))
      .toThrow("fatal: not a git repository");
  });

  it("checks out full git history for the Pages schema archive", () => {
    const workflow = readFileSync(path.resolve(process.cwd(), ".github/workflows/pages.yml"), "utf8");
    expect(workflow).toMatch(/actions\/checkout@v4[\s\S]*?fetch-depth:\s*0/);
  });
});
