import { test, expect } from "@playwright/test";
import { readFile, stat } from "node:fs/promises";
import * as path from "node:path";
import {
  chooseGrouping,
  continueToFormatExport,
  dismissWelcome,
  HF_CSV,
  importDictionary,
  openApp,
  proceedFromQa,
  proceedFromSchema,
  resolveAmbiguousTypes,
  runStats,
  uploadDataset,
} from "./helpers/workflow";

// This smoke path follows the combined ImportStage: file → study settings →
// sheet/header → dictionary → schema → QA → plan → statistics → export.
// ImportStage.tsx is the source of truth when this flow changes.
// The reusable steps live in ./helpers/workflow.ts (shared with data-locality.spec.ts).
test("End-to-end smoke test for DOCX export", async ({ page }) => {
  test.setTimeout(360_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openApp(page);
  await dismissWelcome(page);

  await uploadDataset(page);
  await importDictionary(page);

  await resolveAmbiguousTypes(page);
  await proceedFromSchema(page);

  await proceedFromQa(page);
  await chooseGrouping(page, "DEATH_EVENT");
  await runStats(page);
  await continueToFormatExport(page);

  await page.getByText("Override individual settings", { exact: false }).click();
  const overridePanel = page.getByTestId("journal-override-panel");
  await expect(overridePanel).toBeVisible();
  await expect.poll(() => overridePanel.evaluate((panel) => panel.getBoundingClientRect().width)).toBeGreaterThan(640);
  const threshold = page.getByLabel("P-value Threshold");
  await expect.poll(() => threshold.evaluate((input) => input.scrollWidth <= input.clientWidth)).toBe(true);

  const downloadPromise = page.waitForEvent("download");
  await page.locator("#download-docx").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/EasyTableOne_.*\.docx/);

  const downloadPath = await download.path();
  expect(downloadPath).toBeTruthy();
  expect((await stat(downloadPath!)).size).toBeGreaterThan(0);

  const firstReproDownloadPromise = page.waitForEvent("download");
  await page.getByTestId("download-repro-json").click();
  const firstReproDownload = await firstReproDownloadPromise;
  const firstReproPath = await firstReproDownload.path();
  expect(firstReproPath).toBeTruthy();
  const firstRepro = JSON.parse(await readFile(firstReproPath!, "utf8"));
  const firstAuditText = JSON.stringify(firstRepro.analysisPlan.auditLog);
  expect(firstAuditText).toContain("heart_failure_dictionary.csv");

  await page.getByRole("button", { name: /1\. Import data/ }).click();
  await page.getByRole("button", { name: "Replace" }).click();
  const sampleDir = path.dirname(HF_CSV);
  await uploadDataset(page, path.join(sampleDir, "synthetic_edge_cases.csv"));
  await importDictionary(page, path.join(sampleDir, "synthetic_edge_cases_dictionary.csv"));
  await resolveAmbiguousTypes(page);
  await proceedFromSchema(page);
  const reviewAcknowledgments = page.getByRole("checkbox", { name: "I acknowledge this issue" });
  for (let index = 0; index < await reviewAcknowledgments.count(); index++) {
    await reviewAcknowledgments.nth(index).check();
  }
  await proceedFromQa(page);
  await chooseGrouping(page, "group");
  await page.getByRole("checkbox", { name: "I acknowledge this group size warning and want to proceed" }).check();
  await runStats(page);
  await continueToFormatExport(page);

  const secondReproDownloadPromise = page.waitForEvent("download");
  await page.getByTestId("download-repro-json").click();
  const secondReproDownload = await secondReproDownloadPromise;
  const secondReproPath = await secondReproDownload.path();
  expect(secondReproPath).toBeTruthy();
  const secondRepro = JSON.parse(await readFile(secondReproPath!, "utf8"));
  const secondAuditText = JSON.stringify(secondRepro.analysisPlan.auditLog);
  expect(secondRepro.analysisPlan.includedVariables).toContain("cont_normal");
  expect(secondRepro.analysisPlan.includedVariables).not.toContain("anaemia");
  expect(secondAuditText).not.toContain("heart_failure_dictionary.csv");
  expect(secondAuditText).not.toContain("heart_failure_clinical_records_dataset.csv");
  expect(secondAuditText).toContain("synthetic_edge_cases_dictionary.csv");
});
