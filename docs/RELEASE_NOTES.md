# EasyTableOne v3.19.3

This document describes EasyTableOne v3.19.3.

This is the tagged release cited in the SoftwareX revision.

- Importing a new dataset in the same browser tab now starts a fresh analysis. The previous dataset's audit log, analysis plan, data-check choices and results are cleared.
- Every object passed between pipeline stages is checked at runtime against its declared schema. A failed check stops the step with a message and produces no output. The data model is published as JSON Schema files, with a field dictionary (`data-model-fields.md`) and a diagram (`figures/data_model.svg`).
- A documentation site with the guides, the data model and the API reference is published at <https://pharmaco-omicslab.github.io/easytableone/>.
- For Excel columns holding TRUE/FALSE values, two defects are fixed: choosing the displayed level no longer shows zero counts, and the event selected for modeling is now the one modeled. Results for other data are unchanged.
- Fast validation now reuses the penalty strength (and, for elastic net, the mixing ratio) selected on the full data in every bootstrap resample, as documented; previously, under the default one-standard-error rule, it re-selected the penalty in each resample with two inner folds. The penalty chosen under that rule is now also reported. Odds ratios are unchanged, and so is thorough validation with the default out-of-bag intervals. With the optional nested-bootstrap intervals, whose inner loop always uses the fast settings, each inner loop now reuses the penalty of its outer fit, as it already did under the minimum-error rule.
- Tests at this release. 1,153 unit, integration and Pyodide tests in 136 files. In the public repository's continuous integration, 1,136 pass and 17 are skipped because they need datasets that are not distributed or run only on request. End-to-end tests of the production build passed locally in Google Chrome 158, Firefox 148 and WebKit 26.4 (Playwright 1.59.1), offline in Chrome and Firefox.
- Validation re-run on this release. Python `tableone` 814 of 814 comparable statistics agreed (53 not comparable, maximum absolute difference 0.0005), and the Heart Failure table is identical to v3.19.2.

## Previous release: v3.19.2

This release was cited in the first SoftwareX revision.

- Redesigned interface. A left-hand step rail guides the seven steps, and the Format and export step shows journal style, live preview, overrides and downloads together. The journal override panel now adapts to its width, so its settings stay readable on smaller screens.
- Download All collects every export (manuscript table in DOCX, XLSX, CSV and LaTeX, reproducibility record, analysis script, data-quality and methods reports, figures) in one ZIP file with a manifest.
- Data checks point out categories with fewer than 10 observations in a table variable (added in v3.19.1).
- Tests at this release. 1,097 unit, integration and Pyodide tests in 128 files, plus end-to-end tests of the production build in Chromium 147, Firefox 148 and WebKit 26.4 (Playwright 1.59.1), offline in Chromium and Firefox. The interactive check used Google Chrome 155 on Windows 11.
- Validation re-run on this release. Python `tableone` 814 of 814 comparable statistics agreed (53 not comparable, maximum absolute difference 0.0005). R `tableone` 1,759 of 1,759 agreed (72 not comparable).

### Known issue

- The audit log in the reproducibility record is not cleared when a second dataset is imported in the same browser tab, so entries from the earlier dataset (for example its dictionary import) are carried into the later record. Statistics are not affected. Reload the page before analysing another dataset. Fixed in v3.19.3.

## Previous release: v3.19.1

- New advisory in Data checks: categories with fewer than 10 observations in a table variable are pointed out.

## Previous release: v3.19.0

This release prepares EasyTableOne for the SoftwareX revision.

## Privacy and offline use

- Exported JSON records no longer contain per-observation values. Reproducibility and diagnostics exports retain aggregate results while omitting plot data that could reveal individual records.
- The EDA report works without loading chart libraries from a third-party CDN, and the production build excludes unused Pyodide console pages.
- Content Security Policy and browser checks cover data locality and offline behavior.

## Reliability and documentation

- Uploads are limited to 100,000 data rows because analysis runs in the browser's memory.
- CI checks the public mirror, runs the unit, scientific-Python, and browser test suites, and records a generated test inventory.
- Added benchmark tooling for runtime and memory measurements on representative datasets.
- Journal formatting rules now include source provenance and review dates. Developer documentation describes the architecture, exports, validation, and journal rules.
- Updated JAMA and Lancet formatting to clarify missing data, percentage precision, P-value precision, and table headings.

## Statistical validation

- EasyTableOne was independently cross-validated against R `tableone` using five clinical and synthetic tiers. Of 1,831 records, 1,759 agreed, 0 disagreed, and 72 were classified as not comparable under documented rules. The validation files are available in the [release repository](https://github.com/Pharmaco-OmicsLab/easytableone/tree/main/validation/r/).
- The Python `tableone` golden validation remains at 814 comparable records, 53 not-comparable records, and a maximum absolute difference of 0.0005.

## Citation

The tagged release is [EasyTableOne v3.19.3](https://github.com/Pharmaco-OmicsLab/EasyTableOne/releases/tag/v3.19.3).
