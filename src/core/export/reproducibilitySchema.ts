import { z } from "zod";
import {
  AnalysisPlanSchema,
  FormattedTableSchema,
  JournalConfigSchema,
  SchemaSchema,
  StatisticalResultsSchema,
} from "../types/index.ts";
import { LogisticResultSchema, LogisticValidationSchema, MlResultSchema } from "../modeling/schemas.ts";

const aggregateResultsSchema = StatisticalResultsSchema.extend({
  perVariable: z.array(StatisticalResultsSchema.shape.perVariable.element.extend({ plotData: z.never().optional().describe("Observation-level plot data is excluded from the aggregate record.") })).describe("Aggregate results for each included variable, excluding plotting data."),
});

const warningSchema = z.object({
  checkId: z.string().describe("Identifier of the data-quality check."),
  tier: z.string().describe("Severity tier assigned to the finding."),
  category: z.string().describe("Category assigned to the finding."),
  variable: z.string().optional().describe("Name of the affected variable, when applicable."),
  title: z.string().describe("Short title describing the finding."),
  detail: z.string().optional().describe("Additional detail included for small-category advisories."),
  affectedCount: z.number().optional().describe("Number of observations or values affected by the finding."),
  response: z.string().describe("User response recorded for the finding."),
  timestamp: z.string().describe("ISO timestamp of the recorded response."),
  fixDetails: z.string().optional().describe("Description of a fix applied to the finding."),
  metadataOnly: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional().describe("Non-observation metadata associated with the finding."),
});

const overrideMetadataSchema = z.object({
  field: z.string().describe("Name of the overridden formatting setting."),
  rulesetDefault: z.json().describe("Journal default before the override."),
  overrideValue: z.json().describe("Value selected by the user."),
  timestamp: z.string().describe("ISO timestamp attached to the override record."),
});

const validationPerformance = LogisticValidationSchema.pick({
  aucCorrected: true, aucCorrectedCi: true, calibrationSlope: true, calibrationSlopeCi: true,
  calibrationIntercept: true, calibrationInterceptCi: true, brier: true, brierCi: true,
  mcc: true, mccCi: true, f1: true, f1Ci: true,
});
const modelingProjection = z.object({
  outcome: z.string().describe("Name of the modeled outcome."),
  predictors: z.array(z.string()).describe("Names of the selected predictors."),
  subgroupVars: z.array(z.string()).optional().describe("Variables selected for subgroup performance summaries."),
  outcomePositiveLevelConfigured: z.union([z.string(), z.number(), z.boolean()]).nullable().optional().describe("Configured outcome event level, if supplied."),
  model: z.string().optional().describe("Logistic model family used for the fit."),
  lambda: z.number().nullable().optional().describe("Fitted penalty parameter, or null when not applicable."),
  lambdaRuleApplied: z.string().nullable().optional().describe("Rule used to select the penalty."),
  outcomePositiveLevel: z.string().nullable().optional().describe("Outcome level treated as the event."),
  outcomeReferenceLevel: z.string().nullable().optional().describe("Outcome level treated as the reference."),
  seed: z.number().describe("Random seed for modeling and validation."),
  m: z.number().describe("Configured number of imputations."),
  imputationOutcomeIncluded: z.boolean().describe("Whether the outcome is included during imputation."),
  B: z.number().optional().describe("Requested number of validation bootstrap resamples."),
  validationMethod: z.string().optional().describe("Validation procedure used for the logistic fit."),
  validationCiMethod: z.string().optional().describe("Method actually used for validation confidence intervals."),
  validationCiMethodConfigured: z.string().optional().describe("Validation confidence-interval method selected by the user."),
  validationCiLevel: z.number().optional().describe("Confidence level for validation intervals as a proportion."),
  validationPerformance: validationPerformance.optional().describe("Aggregate validation metrics and confidence intervals."),
  validationSubgroups: LogisticResultSchema.shape.subgroups.describe("Validation results by selected subgroup."),
  decisionCurve: LogisticResultSchema.shape.decisionCurve.describe("Decision-curve net benefit by threshold."),
  ciBootstrapB: z.number().optional().describe("Requested coefficient-interval bootstrap resamples."),
  classImbalanceHandling: z.literal("none_stratified_cv").optional().describe("Class-imbalance policy used during model comparison."),
  environment: z.object({ runtime: z.string().describe("Modeling runtime name."), pyodideVersion: z.string().describe("Pyodide runtime version.") }).optional().describe("Runtime name and Pyodide version."),
  imputationMethod: z.string().optional().describe("Imputation method used in the fitted logistic model."),
  ciMethods: z.array(z.string()).optional().describe("Distinct interval methods used for fitted terms."),
  terms: z.array(z.object({ label: z.string().describe("Name of the fitted model term."), ciMethod: z.string().optional().describe("Method used for the coefficient interval."), selectionFrequency: z.number().nullable().optional().describe("Proportion of resamples selecting the term.") })).optional().describe("Fitted term labels, interval methods, and selection frequencies."),
  regime: LogisticResultSchema.shape.regime.pick({ n: true, events: true, nonevents: true, p: true, epv: true }).optional().describe("Sample size, event counts, predictor count, and events per variable."),
  ml: z.object({
    models: z.array(z.string()).describe("Names of benchmark models."), folds: MlResultSchema.shape.folds,
    imputationMethod: z.string().optional().describe("Fold-wise imputation method."), nEvaluated: z.number().optional().describe("Number of observations evaluated."), confusionBasis: z.string().optional().describe("Basis used to aggregate confusion counts."),
    classificationThreshold: z.number().optional().describe("Probability threshold used for class predictions."),
    comparison: z.array(MlResultSchema.shape.comparison.element.extend({ hyperparameters: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional().describe("Hyperparameters reported for the model.") })).describe("Comparison metrics and hyperparameters by model."),
    decisionCurves: z.record(z.string(), LogisticResultSchema.shape.decisionCurve.unwrap().unwrap()).optional().describe("Decision curves keyed by model name."),
    subgroups: z.record(z.string(), LogisticResultSchema.shape.subgroups.unwrap()).optional().describe("Subgroup performance keyed by model name."),
  }).optional().describe("Aggregate machine-learning comparison and cross-validation metadata."),
});

export const ReproducibilityRecordSchema = z.object({
  aggregateOnlyNotice: z.string().describe("Explains that the record contains aggregate results only."),
  appVersion: z.string().describe("Application version that created this record."),
  rulesetVersion: z.string().describe("Version of journal formatting rules used."),
  rulesetProvenance: JournalConfigSchema.shape.provenance.describe("Source and review dates for the selected journal rules."),
  libraryVersions: z.record(z.string(), z.string()).describe("Versions of scientific libraries used in analysis."),
  analysisPlan: AnalysisPlanSchema.describe("Plan and audit history used for the analysis."),
  schema: SchemaSchema.describe("Column schema used by the analysis."),
  results: aggregateResultsSchema.describe("Aggregate statistical results without observation-level plot data."),
  formattedTable: FormattedTableSchema.describe("Formatted Table 1 output."),
  generatedAt: z.string().describe("ISO timestamp for record generation."),
  dataQualityWarnings: z.array(warningSchema).describe("Recorded data-quality decisions included in the record."),
  userOverrides: z.array(overrideMetadataSchema).optional().describe("Journal formatting overrides and their defaults."),
  inputDataHash: z.string().optional().describe("Optional SHA-256 hash of JSON.stringify(data.rows)."),
  testOverrides: z.array(z.object({
    variable: z.string().describe("Variable whose automatically selected test was overridden."),
    method: z.string().describe("Statistical test method selected by the user."),
    autoMethod: z.string().describe("Method automatically selected before the override."),
    assumptionCheckContradicted: z.boolean().describe("Whether an assumption check contradicted the selected test."),
    timestamp: z.string().describe("ISO timestamp when the test override was made."),
  })).optional().describe("User-selected statistical test methods and their automatic alternatives."),
  modeling: modelingProjection.optional().describe("Aggregate modeling configuration, results, and validation metadata."),
}).strict().describe("Aggregate-only reproducibility record; JSON Schema omits Zod-only provenance and P-value threshold refinements.");

export type ReproducibilityRecord = z.infer<typeof ReproducibilityRecordSchema>;
