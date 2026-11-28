import { z } from "zod";

const nullableNumber = z.number().nullable();
const confidenceInterval = z.tuple([z.number(), z.number()]).nullable();

const curvePoint = z.object({
  predicted: z.number().describe("Mean predicted event probability in the group."),
  observed: z.number().describe("Observed event proportion in the group."),
  n: z.number().describe("Number of observations in the group."),
});

const decisionCurveSchema = z.object({
  basis: z.enum(["apparent", "pooled_repeated_cv", "optimism_corrected"]).describe("Evaluation basis for the decision curve."),
  prevalence: z.number().describe("Observed event prevalence as a proportion."),
  points: z.array(z.object({
    threshold: z.number().describe("Probability threshold for classifying an event."),
    netBenefit: nullableNumber.describe("Net benefit of using the model at this threshold."),
    netBenefitTreatAll: nullableNumber.describe("Net benefit of treating all observations at this threshold."),
  })).describe("Decision-curve estimates at individual thresholds."),
});

const subgroupSchema = z.object({
  variable: z.string().describe("Variable used to define subgroups."),
  basis: z.enum(["apparent", "pooled_repeated_cv", "optimism_corrected"]).describe("Evaluation basis for subgroup metrics."),
  levels: z.array(z.object({
    level: z.string().describe("Subgroup level as displayed by the worker."),
    n: z.number().describe("Number of observations in this subgroup."),
    events: z.number().describe("Number of modeled events in this subgroup."),
    auc: nullableNumber.describe("Area under the ROC curve for this subgroup."),
    calibrationSlope: nullableNumber.describe("Calibration slope for this subgroup."),
    calibrationIntercept: nullableNumber.optional().describe("Calibration intercept for this subgroup."),
    brier: nullableNumber.describe("Brier score for this subgroup."),
    reason: z.literal("insufficient_events").optional().describe("Reason subgroup metrics are unavailable."),
  })).describe("Performance estimates for each observed subgroup level."),
});

export const LogisticValidationSchema = z.object({
  method: z.string().optional().describe("Validation procedure used for the model."),
  bEffective: z.number().optional().describe("Number of successful bootstrap resamples."),
  firthFallbackCount: z.number().optional().describe("Number of resamples requiring a Firth fallback."),
  ciMethod: z.enum(["bootstrap_oob", "bootstrap_nested", "bootstrap_full_sample", "none"]).optional().describe("Method used to calculate validation intervals."),
  ciLevel: z.number().optional().describe("Confidence level for validation intervals as a proportion."),
  curveBasis: z.literal("apparent").optional().describe("Evaluation basis used for the displayed curves."),
  scalarBasis: z.enum(["apparent", "optimism_corrected"]).optional().describe("Evaluation basis used for scalar metrics."),
  aucApparent: nullableNumber.describe("Apparent area under the ROC curve."),
  aucOptimism: nullableNumber.describe("Estimated optimism in apparent ROC area."),
  aucCorrected: nullableNumber.describe("Optimism-corrected ROC area, when available."),
  aucCorrectedCi: confidenceInterval.optional().describe("Confidence interval for corrected ROC area."),
  calibrationSlope: nullableNumber.describe("Estimated calibration slope."),
  calibrationSlopeCi: confidenceInterval.optional().describe("Confidence interval for calibration slope."),
  calibrationIntercept: nullableNumber.describe("Estimated calibration intercept."),
  calibrationInterceptCi: confidenceInterval.optional().describe("Confidence interval for calibration intercept."),
  brier: nullableNumber.describe("Brier score for predicted probabilities."),
  brierCi: confidenceInterval.optional().describe("Confidence interval for the Brier score."),
  mcc: nullableNumber.optional().describe("Matthews correlation coefficient at the classification threshold."),
  mccCi: confidenceInterval.optional().describe("Confidence interval for Matthews correlation coefficient."),
  f1: nullableNumber.optional().describe("F1 score at the classification threshold."),
  f1Ci: confidenceInterval.optional().describe("Confidence interval for the F1 score."),
  unstableMetrics: z.array(z.string()).optional().describe("Metrics suppressed or marked unstable during validation."),
  unstableReason: z.string().nullable().optional().describe("Reason validation metrics are unstable, when reported."),
  rocCurve: z.array(z.object({ fpr: z.number().describe("False-positive rate."), tpr: z.number().describe("True-positive rate."), threshold: nullableNumber.describe("Probability threshold at this ROC point.") })).describe("ROC curve points and their classification thresholds."),
  calibrationCurve: z.array(curvePoint).describe("Grouped predicted and observed outcome proportions."),
}).describe("Apparent and resampling validation metrics for a logistic model.");

export const ModelingSetupSchema = z.object({
  outcome: z.string().describe("Name of the binary outcome variable."),
  outcomePositiveLevel: z.union([z.string(), z.number(), z.boolean()]).nullable().optional().describe("Outcome level selected as the modeled event."),
  predictors: z.array(z.string()).describe("Names of predictor variables selected for modeling."),
  referenceLevels: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).describe("Reference category for each categorical predictor."),
  imputation: z.object({
    policy: z.enum(["complete_case", "mean", "median", "mode", "constant", "knn", "rf", "mice"]).describe("Missing-data method used for modeling."),
    m: z.number().describe("Number of multiple imputations requested."),
    knnNeighbors: z.number().optional().describe("Number of neighbors used by kNN imputation."),
    constantNumeric: z.number().optional().describe("Constant used to fill missing numeric values."),
    constantLabel: z.string().optional().describe("Constant label used to fill missing categorical values."),
    includeOutcome: z.boolean().optional().describe("Whether the outcome is included as an imputation predictor."),
  }).describe("Missing-data policy and its imputation parameters."),
  goal: z.enum(["adjust", "select"]).describe("Whether the goal is adjustment or predictor selection."),
  seed: z.number().describe("Random seed used by modeling and validation."),
  model: z.enum(["plain", "ridge", "lasso", "elasticnet", "firth"]).describe("Selected logistic model family."),
  lambdaRule: z.enum(["lambda_1se", "lambda_min"]).describe("Cross-validation rule used to select the penalty."),
  validationB: z.number().describe("Number of bootstrap resamples requested for validation."),
  ciBootstrapB: z.number().describe("Number of bootstrap resamples requested for coefficient intervals."),
  fastMode: z.boolean().describe("Whether to use the reduced-computation modeling mode."),
  validationCiMethod: z.enum(["oob", "nested", "full_sample"]).optional().describe("Configured bootstrap method for validation intervals."),
  subgroupVars: z.array(z.string()).optional().describe("Variables selected for subgroup performance summaries."),
}).describe("User-selected modeling configuration.");

const metricSummary = z.object({
  mean: nullableNumber.describe("Mean metric across validation runs."),
  sd: nullableNumber.describe("Standard deviation of the metric across validation runs."),
  ciLow: nullableNumber.optional().describe("Lower confidence interval bound."),
  ciHigh: nullableNumber.optional().describe("Upper confidence interval bound."),
  ciBasis: z.enum(["logit", "fisher_z"]).optional().describe("Transformation used to calculate the interval."),
});

const oddsRatioRow = z.object({
  variable: z.string().optional().describe("Underlying predictor variable name."),
  label: z.string().describe("Name of the model term."),
  displayLabel: z.string().optional().describe("Display label for the model term."),
  level: z.string().nullable().optional().describe("Categorical level represented by the term, when applicable."),
  or: nullableNumber.describe("Estimated odds ratio."),
  ciLow: nullableNumber.describe("Lower confidence interval bound for the odds ratio."),
  ciHigh: nullableNumber.describe("Upper confidence interval bound for the odds ratio."),
  p: nullableNumber.describe("P value for the model term."),
  ciMethod: z.string().optional().describe("Method used to calculate the coefficient interval."),
  method: z.string().optional().describe("Fitting method used for this estimate."),
  selectionFrequency: nullableNumber.optional().describe("Proportion of resamples selecting this term."),
});

const logisticRegime = z.object({
  n: z.number().describe("Number of observations available for modeling."),
  events: z.number().describe("Size of the smaller outcome class used for regime assessment."),
  nonevents: z.number().describe("Size of the larger outcome class used for regime assessment."),
  p: z.number().describe("Number of expanded predictor terms."),
  epv: z.number().describe("Smaller-class observations per predictor term."),
  pGeN: z.boolean().describe("Whether the number of predictor terms is at least the sample size."),
  recommendedModels: z.array(z.enum(["plain", "ridge", "lasso", "elasticnet", "firth"])).describe("Models recommended for the observed regime."),
  plainMleAllowed: z.boolean().describe("Whether unpenalized maximum likelihood is allowed by the regime check."),
  rationale: z.string().describe("Explanation of the regime recommendation."),
  separation: z.object({
    separated: z.boolean().describe("Whether complete separation was detected."),
    quasi: z.boolean().describe("Whether quasi-separation was detected."),
    convergenceWarning: z.boolean().optional().describe("Whether the diagnostic fit raised a convergence warning."),
    culprits: z.array(z.string()).describe("Predictor terms implicated in separation."),
    detection: z.string().optional().describe("Separation diagnostic method."),
  }).optional().describe("Separation diagnostics when performed."),
});

export const LogisticResultSchema = z.object({
  regime: logisticRegime.describe("Sample size, events, and modeling-regime diagnostics."),
  univariate: z.array(oddsRatioRow).describe("Univariate odds ratios and confidence intervals."),
  adjusted: z.array(oddsRatioRow).describe("Adjusted odds ratios and confidence intervals."),
  equation: z.string().describe("Fitted log-odds equation using underlying variable names."),
  displayEquation: z.string().optional().describe("Fitted equation using display labels when available."),
  selected: z.array(z.string()).describe("Expanded model-term names retained by the fitted model, including categorical contrasts."),
  model: z.enum(["plain", "ridge", "lasso", "elasticnet", "firth"]).describe("Logistic model family used for the fit."),
  lambda: nullableNumber.describe("Penalty parameter used for the fit, or null for an unpenalized fit."),
  lambdaRuleApplied: z.union([z.enum(["lambda_1se", "lambda_min", "fixed_lambda"]), z.string()]).nullable().optional().describe("Rule actually used to select the penalty."),
  outcomeEventLevel: z.string().nullable().optional().describe("Outcome level treated as the event."),
  outcomeReferenceLevel: z.string().nullable().optional().describe("Outcome level treated as the reference."),
  imputationMethod: z.string().optional().describe("Label for the imputation method applied during fitting."),
  diagnostics: z.record(z.string(), z.unknown()).describe("Method-specific fit and separation diagnostics."),
  unmatchedPredictors: z.array(z.string()).optional().describe("Requested predictors that could not be matched to model terms."),
  validation: LogisticValidationSchema.nullable().describe("Validation performance, or null if unavailable."),
  decisionCurve: decisionCurveSchema.nullable().optional().describe("Net-benefit estimates over decision thresholds."),
  subgroups: z.array(subgroupSchema).optional().describe("Performance estimates stratified by selected variables."),
}).describe("Fitted logistic model, coefficients, diagnostics, and validation.");

const mlModelResult = z.object({
  name: z.string().describe("Benchmark model name."),
  metrics: z.object({
    auc: metricSummary.describe("Area under the ROC curve."),
    sens: metricSummary.describe("Sensitivity at the classification threshold."),
    spec: metricSummary.describe("Specificity at the classification threshold."),
    balacc: metricSummary.describe("Balanced accuracy at the classification threshold."),
    mcc: metricSummary.optional().describe("Matthews correlation coefficient."),
    f1: metricSummary.optional().describe("F1 score."),
  }).describe("Cross-validation performance summaries."),
  roc: z.object({ grid: z.array(z.number()).describe("False-positive-rate grid."), mean: z.array(z.number()).describe("Mean true-positive rate at each grid point."), sd: z.array(z.number()).describe("Standard deviation at each grid point.") }).describe("Cross-validated ROC curve."),
  varImportance: z.array(z.object({ name: z.string().describe("Predictor name."), score: z.number().describe("Importance score for the predictor.") })).describe("Predictor importance scores."),
  importanceAvailable: z.boolean().optional().describe("Whether predictor importance was available."),
  calibration: z.object({ slope: nullableNumber.describe("Calibration slope."), intercept: nullableNumber.describe("Calibration intercept."), curve: z.array(curvePoint).describe("Grouped calibration curve points."), brier: nullableNumber.describe("Brier score.") }).describe("Calibration estimates and curve."),
  confusion: z.object({ tp: z.number().describe("True-positive count."), fp: z.number().describe("False-positive count."), fn: z.number().describe("False-negative count."), tn: z.number().describe("True-negative count.") }).describe("Confusion-matrix counts."),
  confusionBasis: z.string().optional().describe("Basis used to aggregate confusion counts."),
  classificationThreshold: z.number().optional().describe("Probability threshold used for class predictions."),
  cvFolds: z.number().optional().describe("Number of cross-validation folds."),
  cvRepeats: z.number().optional().describe("Number of cross-validation repeats."),
  decisionCurve: decisionCurveSchema.nullable().optional().describe("Decision-curve estimates when available."),
  subgroups: z.array(subgroupSchema).optional().describe("Performance estimates for requested subgroups."),
  hyperparameters: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional().describe("Hyperparameters reported for this fitted benchmark model."),
});

const mlComparisonRow = z.object({
  model: z.string().describe("Benchmark model name."),
  auc: metricSummary.describe("Area under the ROC curve."),
  sens: metricSummary.describe("Sensitivity at the classification threshold."),
  spec: metricSummary.describe("Specificity at the classification threshold."),
  balacc: metricSummary.describe("Balanced accuracy at the classification threshold."),
  mcc: metricSummary.optional().describe("Matthews correlation coefficient."),
  f1: metricSummary.optional().describe("F1 score."),
});

export const MlResultSchema = z.object({
  models: z.array(mlModelResult).describe("Performance, curves, and importance results for each model."),
  comparison: z.array(mlComparisonRow).describe("Summary performance metrics for comparing models."),
  folds: z.object({ nSplits: z.number().describe("Number of folds per repeat."), nRepeats: z.number().describe("Number of repeated cross-validation runs."), seed: z.number().describe("Random seed for cross-validation splits.") }).describe("Cross-validation fold count, repeats, and random seed."),
  warnings: z.array(z.string()).describe("Warnings emitted during benchmark fitting and evaluation."),
  imputationMethod: z.string().optional().describe("Label for the fold-wise imputation method."),
  nEvaluated: z.number().optional().describe("Number of observations evaluated by the benchmark."),
  confusionBasis: z.string().optional().describe("Basis used to pool confusion counts."),
  classificationThreshold: z.number().optional().describe("Probability threshold used for class predictions."),
}).describe("Cross-validated machine-learning model results.");

export const ModelingResultsSchema = z.object({
  schemaFingerprint: z.string().describe("Fingerprint of the data shape and reviewed schema used for modeling."),
  setup: ModelingSetupSchema.describe("Outcome, predictors, imputation, model, and validation settings."),
  logistic: LogisticResultSchema.nullable().describe("Fitted logistic model and validation results, or null when unavailable."),
  ml: MlResultSchema.nullable().optional().describe("Machine-learning benchmark results when the benchmark has been run."),
  generatedAt: z.string().describe("ISO timestamp when the modeling result was generated."),
}).describe("Modeling results associated with a schema and setup.");
