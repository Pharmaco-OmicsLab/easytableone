import { z } from "zod";

export const CellSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);
export type Cell = z.infer<typeof CellSchema>;

export const ParseWarningSchema = z.object({
  message: z.string(),
  row: z.number().optional(),
  column: z.string().optional(),
});
export type ParseWarning = z.infer<typeof ParseWarningSchema>;

export const DataFrameSchema = z.object({
  columns: z.array(
    z.object({
      originalName: z.string(),
      name: z.string(),
    }),
  ).describe("Original and normalized column names in input order."),
  rows: z.array(z.array(CellSchema)).describe("Parsed input rows, each ordered by columns."),
  meta: z.object({
    sourceFile: z.string(),
    sheetName: z.string().optional(),
    parseWarnings: z.array(ParseWarningSchema),
    locale: z.object({
      decimalSeparator: z.literal("."),
      thousandSeparator: z.literal(","),
    }),
    detectedHeaderRow: z.number(),
    confirmedHeaderRow: z.number(),
    encoding: z.string(),
    missingSentinels: z.array(z.string()),
    excelErrorCounts: z.record(z.string(), z.number().int().nonnegative()).optional(),
  }).describe("Source file and parser metadata."),
});
export type DataFrame = z.infer<typeof DataFrameSchema>;

export const ColumnTypeSchema = z.enum([
  "continuous",
  "binary",
  "categorical_nominal",
  "categorical_ordinal",
  "date",
  "id_like",
  "numeric_encoded_categorical_ambiguous",
  "unsupported",
]);
export type ColumnType = z.infer<typeof ColumnTypeSchema>;
export const LevelCodeSchema = z.union([z.string(), z.number(), z.boolean()]);

export const SchemaColumnSchema = z.object({
  name: z.string().describe("Input header trimmed of surrounding whitespace."),
  inferredType: ColumnTypeSchema.describe("Column type inferred from observed values before user review."),
  confirmedType: ColumnTypeSchema.describe("Column type confirmed by the user in the Variable types step; drives test selection."),
  label: z.string().optional().describe("Optional variable label supplied by the dictionary or user."),
  /** Display label from dictionary import or manual override. Used in docx, title, diagnostics. */
  displayLabel: z.string().optional().describe("Display label used in tables, titles, and diagnostics."),
  units: z.string().optional().describe("Measurement unit displayed with the variable label."),
  boundsConceptId: z.string().optional().describe("Identifier of the matching sanity-bounds concept."),
  levels: z
    .array(
      z.object({
        code: LevelCodeSchema.describe("Original category code."),
        label: z.string().describe("Display label for this category code."),
        order: z.number().optional().describe("Optional ordinal position of the category."),
      }),
    )
    .optional().describe("Declared codes and labels, with optional ordinal order."),
  referenceLevel: LevelCodeSchema.optional().describe("Category used as the reference level for modeling."),
  cardinalityTier: z.enum(["ok", "warn", "flag"]).describe("Distinct-value tier used to warn about high-cardinality categorical columns."),
  distinctCount: z.number().int().nonnegative().optional().describe("Number of distinct observed nonmissing values."),
  isWholeNumberNumeric: z.boolean().optional().describe("Whether observed numeric values are whole numbers."),
  exclusionReason: z.string().optional().describe("Reason inference or the user excluded this column from analysis."),
  displayLevel: LevelCodeSchema.optional().describe("Binary category selected for display in the table."),
});
export type SchemaColumn = z.infer<typeof SchemaColumnSchema>;

export const SchemaSchema = z.object({
  columns: z.array(SchemaColumnSchema).describe("Reviewed metadata for each input column."),
  dictionarySource: z.enum(["imported", "manual"]).optional().describe("Whether dictionary metadata was imported or entered manually."),
  dictionaryFingerprint: z.string().optional().describe("Fingerprint identifying the imported dictionary."),
});
export type Schema = z.infer<typeof SchemaSchema>;

export const QualityFlagSchema = z.object({
  type: z.string(),
  message: z.string(),
});
export type QualityFlag = z.infer<typeof QualityFlagSchema>;

export const DictionaryViolationSchema = z.object({
  declaredCodes: z.array(LevelCodeSchema),
  undeclaredValues: z.array(
    z.object({
      value: LevelCodeSchema,
      rowIndices: z.array(z.number().int().nonnegative()),
      count: z.number().int().nonnegative(),
    })
  ),
  resolutionStatus: z.enum(['unresolved', 'reupload_pending', 'treat_as_missing', 'levels_added']),
});
export type DictionaryViolation = z.infer<typeof DictionaryViolationSchema>;

export const DataQualityReportSchema = z.object({
  columns: z.array(
    z.object({
      name: z.string(),
      missingCount: z.number(),
      missingPercent: z.number(),
      outliers: z
        .object({
          method: z.enum(["iqr", "zscore"]),
          rowIndices: z.array(z.number()),
          values: z.array(z.number()),
        })
        .optional(),
      cardinality: z.number(),
      isConstant: z.boolean(),
      flags: z.array(QualityFlagSchema),
      dictionaryViolations: DictionaryViolationSchema.optional(),
    }),
  ),
  overallCompletenessPercent: z.number(),
  blockingErrors: z.array(
    z.object({
      kind: z.enum(["unsupported_type", "dictionary_compliance"]),
      columns: z.array(z.string()),
      message: z.string(),
    }),
  ),
});
export type DataQualityReport = z.infer<typeof DataQualityReportSchema>;

export const OutlierActionSchema = z.object({
  rowIndex: z.number().int().nonnegative().describe("Zero-based index of the affected row; informational for winsorization."),
  action: z.enum(["keep", "exclude", "winsorize"]).describe("Action chosen for the outlier."),
  winsorizeBound: z.enum(["p01_p99", "p025_p975", "p05_p95"]).optional().describe("Column-wide percentile bounds for winsorization."),
});
// NOTE: see PLAN.md §3.3 — for action='winsorize', winsorizeBound is column-wide;
// rowIndex is informational only. Validators do NOT enforce uniqueness of (rowIndex, col).
export type OutlierAction = z.infer<typeof OutlierActionSchema>;

export const StatisticalTestSchema = z.enum([
  "shapiro",
  "ttest",
  "anova",
  "mannwhitney",
  "kruskal",
  "chisquare",
  "fisher",
]);
export type StatisticalTest = z.infer<typeof StatisticalTestSchema>;

export const JSONValueSchema = z.json();
export type JSONValue = z.infer<typeof JSONValueSchema>;

export const AuditEntrySchema = z.object({
  timestamp: z.string().describe("ISO timestamp when the workflow action occurred."),
  action: z.string().describe("Name of the recorded user action or decision."),
  details: z.record(
    z.string(),
    JSONValueSchema,
  ).describe("Metadata describing the recorded action."),
});
export type AuditEntry = z.infer<typeof AuditEntrySchema>;

export const CheckTierSchema = z.enum(["blocking", "review", "advisory"]);
export type CheckTier = z.infer<typeof CheckTierSchema>;

export const CheckCategorySchema = z.enum(["format", "quality", "beautify"]);
export type CheckCategory = z.infer<typeof CheckCategorySchema>;

export const CheckStageSchema = z.enum(["data-review", "plan"]);
export type CheckStage = z.infer<typeof CheckStageSchema>;

export const DataQualityFindingSchema = z.object({
  checkId: z.string(),
  tier: CheckTierSchema,
  category: CheckCategorySchema,
  variable: z.string().optional(),
  title: z.string(),
  detail: z.string(),
  requirement: z.string().optional(),
  remedy: z.string(),
  affectedCount: z.number().int().nonnegative().optional(),
  affectedRowsSample: z.array(z.number().int().nonnegative()).optional(),
  sampleValues: z.array(z.string()).optional(),
  assumedUnitNote: z.string().optional(),
  highlightedValues: z.array(z.union([z.string(), z.number()])).optional(),
  metadataOnly: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
});
export type DataQualityFinding = z.infer<typeof DataQualityFindingSchema>;

export const DataQualityRecordSchema = z.object({
  finding: DataQualityFindingSchema,
  response: z.enum(["fixed", "acknowledged", "overridden", "dismissed", "pending", "applied"]),
  timestamp: z.string(),
  fixDetails: z.string().optional(),
});
export type DataQualityRecord = z.infer<typeof DataQualityRecordSchema>;

export const UserOverridesSchema = z.object({
  numberFormat: z.object({
    thousandSeparator: z.boolean().optional().describe("Whether to group thousands in formatted numbers."),
    decimalPlaces: z.number().min(0).max(4).optional().describe("Number of decimal places used for formatted numbers."),
    suppressTrailingZeros: z.boolean().optional().describe("Whether to omit trailing decimal zeros."),
  }).optional().describe("Overrides for separators, decimal precision, and trailing zeros."),
  iqrDelimiter: z.string().optional().describe("Delimiter placed between the lower and upper quartiles."),
  pValueThreshold: z.string().regex(/^<\d*\.?\d+$/).optional().describe("Display threshold below which P values are shown as a bound."),
  pValueSignificantDigits: z.number().min(1).max(4).optional().describe("Maximum number of decimal places used when formatting P values."),
  titleTemplate: z.string().optional().describe("Replacement template for the table title."),
  variableCodingSectionTitle: z.string().nullable().optional().describe("Coding-notes heading, or null to suppress it."),
  showPlannedZeroCountLevels: z.boolean().optional().describe("Whether to show declared category levels with zero observations."),
  showMissingDataRows: z.boolean().optional().describe("Whether to show rows reporting missing values."),
  hidePValueColumn: z.boolean().optional().describe("Whether to hide the table's P-value column."),
}).strict();
export type UserOverrides = z.infer<typeof UserOverridesSchema>;

export const TestMethodSchema = z.enum([
  "mann_whitney_u",
  "t_test",
  "welch_t_test",
  "chi_square",
  "fishers_exact",
  "kruskal_wallis",
  "oneway_anova",
  "ordinal_rank",
]);
export type TestMethod = z.infer<typeof TestMethodSchema>;

export const TestOverrideSchema = z.object({
  variable: z.string().describe("Name of the variable whose test was changed."),
  method: TestMethodSchema.describe("Statistical method chosen by the user."),
  timestamp: z.string().describe("ISO timestamp when the override was made."),
}).strict();
export type TestOverride = z.infer<typeof TestOverrideSchema>;

export const AnalysisPlanSchema = z.object({
  rulesetVersion: z.string().describe("Version of the journal ruleset used by the analysis."),
  appVersion: z.string().describe("Application version used to construct the plan."),
  researchPopulation: z.enum(["adult", "pediatric", "other"]).default("adult").describe("Population used to select the sanity-bounds library."),
  studyDesign: z.enum(["unspecified", "randomized_trial", "observational", "other"]).default("unspecified").describe("Declared study design used for baseline-testing advice."),
  unitSystem: z.enum(["metric", "imperial"]).default("metric").describe("Unit system used when evaluating sanity bounds."),
  groupingVariable: z.string().describe("Name of the categorical column defining comparison groups."),
  includedVariables: z.array(z.string()).describe("Names of variables selected for the table."),
  variableConfig: z.record(
    z.string(),
    z.object({
      label: z.string().describe("Variable label used in the analysis and table."),
      units: z.string().optional().describe("Measurement unit displayed with the variable."),
      treatAs: ColumnTypeSchema.describe("Confirmed type used to select summary statistics and tests."),
      referenceLevel: LevelCodeSchema.optional().describe("Reference category configured for this variable."),
      bins: z
        .array(
          z.object({
            label: z.string().describe("Display label for the interval."),
            min: z.number().describe("Lower boundary of the interval."),
            max: z.number().describe("Upper boundary of the interval."),
          }),
        )
        .optional().describe("User-defined intervals for categorizing numeric values."),
      missingness: z.enum(["drop_row", "drop_var", "flag", "impute_median", "impute_mode"]).describe("Missing-value strategy selected for this variable."),
      outlierActions: z.array(OutlierActionSchema).optional().describe("Recorded keep, exclude, or winsorize decisions for outliers."),
      statisticalTestOverride: StatisticalTestSchema.optional().describe("Statistical test override stored with the variable configuration."),
      chiSquareYatesCorrection: z.boolean().optional().describe("Whether to apply Yates correction to eligible chi-square tests."),
      displayLevel: LevelCodeSchema.optional().describe("Binary category selected for the table display."),
      levelOrder: z.array(LevelCodeSchema).optional().describe("User-specified display order for categorical levels."),
    }),
  ).describe("Analysis settings keyed by variable name."),
  showSMD: z.boolean().describe("Whether the table displays standardized mean differences."),
  showPValue: z.boolean().describe("Whether the table displays P values."),
  multipleTestingCorrection: z.enum(["none", "bonferroni", "holm", "bh"]).describe("Correction applied across eligible hypothesis tests."),
  randomSeed: z.number().optional().describe("Seed for reproducible randomized statistical procedures."),
  groupOrder: z.array(LevelCodeSchema).optional().describe("User-selected order of comparison groups."),
  auditLog: z.array(AuditEntrySchema).describe("Timestamped record of workflow decisions."),
  userOverrides: UserOverridesSchema.optional().describe("User changes to journal formatting defaults."),
  testOverrides: z.array(TestOverrideSchema).optional().describe("User-selected alternatives to automatic statistical tests."),
});
export type AnalysisPlan = z.infer<typeof AnalysisPlanSchema>;
export type StudyDesign = AnalysisPlan["studyDesign"];

export type SummaryStat = Record<string, any>;
export const SummaryStatSchema: z.ZodType<SummaryStat> = z.record(
  z.string(),
  z.union([
    z.number(),
    z.string(),
    z.boolean(),
    z.null(),
    z.record(z.string(), z.number()),
  ]),
);

export const PostHocSchema = z.object({
  reason: z.string().describe("Reason pairwise comparisons were performed."),
  correction: z.enum(["tukey", "holm"]).describe("Multiplicity correction applied to pairwise comparisons."),
  method: z.enum(["tukey_hsd", "dunn", "pairwise_chi_square_fisher"]).describe("Method used for pairwise comparisons."),
  pairs: z.array(z.object({
    groupA: z.string().describe("First group in the comparison."),
    groupB: z.string().describe("Second group in the comparison."),
    pValueRaw: z.number().nullable().describe("Unadjusted pairwise P value."),
    pValueCorrected: z.number().nullable().describe("Multiplicity-adjusted pairwise P value."),
    perPairTest: z.string().optional().describe("Test used for this pair, when reported."),
    significant: z.boolean().describe("Whether the corrected comparison is significant."),
  })).describe("Group pairs with raw and corrected P values and significance."),
  caveat: z.string().optional().describe("Limitation disclosed with the comparisons."),
  error: z.string().optional().describe("Error encountered while computing pairwise comparisons."),
});
export type PostHoc = z.infer<typeof PostHocSchema>;

export const StatisticalResultsSchema = z.object({
    perVariable: z.array(
      z.object({
        variable: z.string().describe("Name of the analyzed variable."),
        summaryByGroup: z.record(z.string(), SummaryStatSchema).describe("Summary statistics keyed by comparison group; percentages use the 0–100 scale."),
        overallSummary: SummaryStatSchema.describe("Summary statistics across all included groups; percentages use the 0–100 scale."),
        test: z.object({
          name: z.string().describe("Name of the selected statistical test."),
          statistic: z.number().nullable().describe("Computed test statistic, if available."),
          pValue: z.number().nullable().describe("Reported P value, if available."),
          df: z.number().int().nullable().optional().describe("Degrees of freedom, when reported."),
          originalPValue: z.number().nullable().optional().describe("P value before multiple-testing correction, when retained."),
          auxiliary: z.record(z.string(), z.union([z.number(), z.string()]).optional()).optional().describe("Additional method-specific test metadata."),
        }).describe("Selected test, statistic, P value, and method-specific metadata."),
        smd: z.number().nullable().optional().describe("Standardized mean difference when available."),
        postHoc: PostHocSchema.optional().describe("Pairwise comparisons following an eligible omnibus test."),
        notes: z.array(z.string()).describe("Warnings and explanatory notes for this variable."),
        plotData: z.any().optional().describe("Observation-level plotting data is not validated at runtime for performance and is absent from aggregate exports."),
      }),
    ).describe("Results for each included variable."),
    groups: z.array(
      z.object({
        name: z.string().describe("Stringified group code; display labels are resolved later."),
        n: z.number().describe("Number of observations in the comparison group."),
      }),
    ).describe("Names and observation counts of comparison groups."),
    totalN: z.number().describe("Total number of observations included in the grouped analysis."),
    computeMetadata: z.object({
      libVersions: z.record(z.string(), z.string()).describe("Versions of scientific libraries used by the worker."),
      seed: z.number().describe("Random seed used by the statistical engine."),
    }).describe("Scientific library versions and seed used for computation."),
  }).strict();
export type StatisticalResults = z.infer<typeof StatisticalResultsSchema>;

export const RecomputeVariableResultSchema = z.union([
  StatisticalResultsSchema.shape.perVariable.element,
  z.object({
    result: StatisticalResultsSchema.shape.perVariable.element,
    adjustedPValues: z.record(z.string(), z.number().nullable()),
  }).strict(),
]);
export type RecomputeVariableResult = z.infer<typeof RecomputeVariableResultSchema>;

export const FormattedTableSchema = z.object({
  journal: z.string().describe("Identifier of the journal style used to format the table."),
  rulesetVersion: z.string().describe("Version of the formatting rules used."),
  /** Table title with grouping variable annotation (Step 7). */
  title: z.string().describe("Table title with the grouping variable annotation."),
  header: z.array(z.string()).describe("Column headings in their displayed order."),
  headerFootnoteRefs: z.record(z.string(), z.array(z.string())).optional().describe("Footnote markers associated with column headings."),
  rows: z.array(
    z.object({
      indent: z.number().describe("Indentation level for the row label."),
      cells: z.array(z.string()).describe("Formatted cell text in column order."),
      isSubgroup: z.boolean().describe("Whether this row represents a category within a variable."),
      footnoteRefs: z.array(z.string()).describe("Footnote markers referenced by this row."),
    }),
  ).describe("Formatted table rows in display order."),
  footnotes: z.array(
    z.object({
      marker: z.string().describe("Marker used to link this footnote to the table."),
      text: z.string().describe("Explanatory footnote text."),
    }),
  ).describe("Footnote markers and explanatory text."),
  caption: z.string().optional().describe("Optional caption accompanying the table."),
  methodsParagraph: z.string().describe("Generated description of the statistical methods used."),
  /** Variable coding notes section content (Step 4). One entry per recoded variable. */
  codingNotes: z.array(z.string()).optional().describe("Notes listing category codes and labels, including inferred levels and the grouping variable."),
  dataQualityNotes: z.array(z.string()).optional().describe("Notes summarizing recorded data-quality decisions."),
  dataQualitySectionTitle: z.string().nullable().optional().describe("Heading for data-quality notes, or null to suppress it."),
  variableCodingSectionTitle: z.string().nullable().optional().describe("Heading for coding notes, or null to suppress it."),
});
export type FormattedTable = z.infer<typeof FormattedTableSchema>;

export const NormalityLogicSchema = z.object({
  small_n_test: z.string().describe("Normality test used for smaller samples."),
  small_n_threshold_p: z.number().describe("P-value threshold used by the small-sample normality test."),
  large_n_threshold_n: z.number().describe("Sample-size threshold for the large-sample normality rule."),
  large_n_skew_max: z.number().describe("Maximum absolute skewness allowed by the large-sample rule."),
  large_n_kurt_max: z.number().describe("Maximum absolute kurtosis allowed by the large-sample rule."),
});
export type NormalityLogic = z.infer<typeof NormalityLogicSchema>;

export const PlotThemeSchema = z.object({
  seaborn_style: z.enum(["ticks", "white", "whitegrid", "darkgrid", "dark"]).describe("Seaborn plot style."),
  // Palette provenance: NEJM/JAMA/Lancet/Nature Medicine use ggsci palettes; Generic uses Tableau 10.
  color_palette: z.array(z.string()).min(2).describe("Colors used for plotted groups."),
  font_family: z.string().describe("Figure font family."),
  font_size_base: z.number().int().positive().describe("Base figure font size in points."),
  despine: z.boolean().describe("Whether to remove plot spines."),
  bar_edge_color: z.string().describe("Color of bar outlines."),
  bar_edge_linewidth: z.number().nonnegative().describe("Width of bar outlines."),
  line_width: z.number().positive().describe("Width of plotted lines."),
  figure_dpi_screen: z.number().int().positive().describe("Preview resolution in dots per inch."),
  figure_dpi_export: z.number().int().positive().describe("Export resolution in dots per inch."),
});
export type PlotTheme = z.infer<typeof PlotThemeSchema>;

export const JournalConfigSchema = z.object({
  journal_id: z.string().describe("Stable identifier for the journal style."),
  display_name: z.string().describe("Journal name shown in the style selector."),
  provenance: z.object({
    source_title: z.string().describe("Title of the source for the journal guidance."),
    source_url: z.string().url().nullable().describe("URL of the source, or null for the generic style."),
    retrieved_on: z.iso.date().nullable().describe("Date the source was retrieved in YYYY-MM-DD format, or null for the generic style."),
    last_reviewed_on: z.iso.date().describe("Date the rules were last reviewed in YYYY-MM-DD format."),
    notes: z.string().describe("Notes about the provenance or interpretation of the rules."),
  }).describe("Source, retrieval date, and review date for the journal rules."),
  missing_data_label: z.string().optional().describe("Text used for unavailable values in this journal style."),
  /** Title template. `{grouping_label}` placeholder substituted at render time (D40). */
  table_title_template: z.string().optional().describe("Template used to generate the table title."),
  /** Section title for variable coding notes. null suppresses the section (D36). */
  variable_coding_section_title: z.string().nullable().optional().describe("Heading for coding notes, or null to suppress it."),
  data_quality_section_title: z.string().nullable().optional().describe("Heading for data-quality notes, or null to suppress it."),
  /** Number formatting policy (D40). */
  number_format: z.object({
    thousand_separator: z.boolean().describe("Whether formatted numbers use a thousands separator."),
    suppress_trailing_zero: z.boolean().describe("Whether trailing decimal zeros are suppressed."),
    decimal_precision: z.number().int().nonnegative().describe("Default number of decimal places."),
  }).optional().describe("Numeric precision, thousands separator, and trailing-zero policy."),
  p_value_formatting: z.object({
    leading_zero: z.boolean().describe("Whether P values below one include a leading zero."),
    max_decimal_places: z.number().describe("Maximum decimal places for P values."),
    conditional_decimals: z.array(z.object({
      range: z.string().describe("P-value range to which this rule applies."),
      decimals: z.number().optional().describe("Decimal places to use within the range."),
      display: z.string().optional().describe("Literal display to use within the range.")
    })).optional().describe("Precision or display rules for specified P-value ranges."),
    threshold_low: z.string().describe("Display threshold below which P values are shown as a bound."),
    significant_figures: z.number().int().positive().optional().describe("Configured P-value significant-figure setting."),
    exact_p_values: z.boolean().optional().describe("Whether exact P values are requested."),
    decimal_separator: z.string().optional().describe("Decimal separator used for P values."),
    italicize_p: z.boolean().describe("Whether the P symbol is italicized.")
  }).describe("Rules for P-value precision, notation, and threshold display."),
  summary_statistics: z.object({
    continuous_normal: z.string().describe("Summary format for normally distributed continuous variables."),
    continuous_non_normal: z.string().describe("Summary format for non-normal continuous variables."),
    continuous_label_template: z.string().describe("Label template for continuous summaries."),
    iqr_delimiter: z.string().describe("Delimiter between lower and upper quartiles."),
    categorical: z.string().describe("Summary format for categorical variables."),
    percentage_decimals: z.number().describe("Default number of decimal places for percentages."),
    percentage_decimals_rule: z.object({
      below_n: z.number().int().positive().describe("Group-size threshold for the precision override."),
      decimals: z.number().int().nonnegative().describe("Percentage decimal places below the threshold."),
    }).optional().describe("Percentage precision rule for small groups."),
  }).describe("Templates and precision rules for continuous and categorical summaries."),
  table_styling: z.object({
    bold_headers: z.boolean().describe("Whether table headers are bold."),
    indent_subgroups: z.boolean().describe("Whether subgroup rows are indented."),
    row_spacing: z.string().describe("Configured table row spacing."),
    footnote_sequence: z.array(z.string()).describe("Order of footnote symbols.")
  }).describe("Header, indentation, spacing, and footnote style rules."),
  plot_theme: PlotThemeSchema.describe("Colors, fonts, and resolution used for figures."),
}).superRefine((journal, context) => {
  const generic = journal.journal_id === "GENERIC";
  if (!generic && (journal.provenance.source_url === null || journal.provenance.retrieved_on === null)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["provenance"], message: "Only GENERIC may omit a provenance URL or retrieval date" });
  }
  if (journal.provenance.retrieved_on && journal.provenance.last_reviewed_on < journal.provenance.retrieved_on) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["provenance", "last_reviewed_on"], message: "Review date cannot precede retrieval date" });
  }
});
export type JournalConfig = z.infer<typeof JournalConfigSchema>;

export const JournalRulesetSchema = z.object({
  EasyTableOne_Ruleset: z.object({
    version: z.string().describe("Version identifier for this set of journal rules."),
    changelog: z.string().optional().describe("Summary of changes to the ruleset."),
    review_policy: z.object({
      cadence_months: z.number().int().positive().describe("Review interval in months."),
      also_before: z.string().describe("Additional occasion on which review is due."),
      report_discrepancy: z.string().describe("Instructions for reporting a guidance discrepancy."),
    }).describe("Cadence and process for reviewing journal guidance."),
    global_defaults: z.object({
      missing_data_label: z.string().describe("Default text used for unavailable values."),
      normality_logic: NormalityLogicSchema.describe("Shared rules for assessing normality."),
      test_selection_logic: z.record(z.string(), z.string()).describe("Descriptions of the shared statistical-test selection rules.")
    }).describe("Defaults shared across journal configurations."),
    journals: z.array(JournalConfigSchema).describe("Journal-specific formatting and figure configurations."),
    logic_mapping: z.array(z.object({
      if: z.string().describe("Condition under which the mapping applies."),
      then: z.record(z.string(), z.string()).describe("Formatting settings associated with the condition.")
    })).describe("Mapping of formatting conditions to rules."),
  }).describe("Versioned journal rules and shared defaults."),
}).superRefine((ruleset, context) => {
  for (const [index, journal] of ruleset.EasyTableOne_Ruleset.journals.entries()) {
    const threshold = journal.p_value_formatting.threshold_low;
    if (!threshold.startsWith("<")) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["EasyTableOne_Ruleset", "journals", index, "p_value_formatting", "threshold_low"],
        message: `threshold_low must start with '<'; received ${threshold}`,
      });
      continue;
    }
    const separator = journal.p_value_formatting.decimal_separator ?? ".";
    const normalized = threshold.slice(1).trim().replace(/[·,]/g, ".").replace(separator, ".");
    const value = Number(normalized);
    if (!Number.isFinite(value) || value <= 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["EasyTableOne_Ruleset", "journals", index, "p_value_formatting", "threshold_low"],
        message: `threshold_low must contain a positive numeric bound; received ${threshold}`,
      });
    }
  }
});
export type JournalRuleset = z.infer<typeof JournalRulesetSchema>;
