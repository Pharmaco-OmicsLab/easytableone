import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import yaml from "yaml";

describe("GitHub Pages workflow", () => {
  it("builds and deploys only the documentation site on release or manual dispatch", () => {
    const workflow = yaml.parse(readFileSync(resolve(process.cwd(), ".github/workflows/pages.yml"), "utf8"));
    expect(workflow.on).toEqual({ release: { types: ["published"] }, workflow_dispatch: null });
    expect(workflow.permissions).toEqual({ contents: "read" });
    expect(workflow.concurrency).toEqual({ group: "pages", "cancel-in-progress": false });
    const build = workflow.jobs.build;
    expect(build.if).toBe("github.repository == 'Pharmaco-OmicsLab/easytableone'");
    expect(build.permissions).toEqual({ contents: "read", pages: "write", "id-token": "write" });
    expect(build.steps.map((step: { uses?: string; run?: string }) => step.uses ?? step.run)).toEqual([
      "actions/checkout@v4", "corepack enable && corepack prepare pnpm@9 --activate", "actions/setup-node@v4",
      "pnpm install --frozen-lockfile", "pnpm docs:site", "actions/configure-pages@v5", "actions/upload-pages-artifact@v3",
    ]);
    expect(build.steps[0].with.lfs).toBe(false);
    expect(build.steps[2].with["node-version"]).toBe("22");
    expect(build.steps[6].with.path).toBe("docs/api");
    expect(workflow.jobs.deploy.needs).toBe("build");
    expect(workflow.jobs.deploy.environment).toEqual({ name: "github-pages", url: "${{ steps.deployment.outputs.page_url }}" });
    expect(workflow.jobs.deploy.steps[0]).toMatchObject({ id: "deployment", uses: "actions/deploy-pages@v4" });
    expect(JSON.stringify(workflow)).not.toMatch(/pnpm build|vite build|public\/|server configuration/i);
  });
});
