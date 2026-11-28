/** Output controls in Format & Export, including conditional modeling and figure actions. */
export const OTHER_EXPORTS = [
  { id: "download-figures-zip", label: "Figures ZIP" },
  { id: "download-repro-json", label: "Reproducibility JSON" },
  { id: "download-analysis-history", label: "Reproducible Python" },
  { id: "download-diagnostics-csv", label: "Diagnostics CSV" },
  { id: "download-diagnostics-json", label: "Diagnostics JSON" },
  { id: "download-data-quality-report", label: "Data quality Markdown" },
  { id: "download-data-quality-docx", label: "Data quality DOCX" },
  { id: "download-data-quality-pdf", label: "Data quality print/PDF" },
  { id: "download-methods-summary", label: "Methods summary Markdown" },
  { id: "download-methods-summary-docx", label: "Methods summary DOCX" },
  { id: "download-eda-report", label: "EDA report HTML" },
  { id: "download-eda-summary", label: "EDA summary Markdown" },
  { id: "download-report-html", label: "Full report HTML" },
  { id: "download-report-source", label: "Full report source ZIP" },
  { id: "open-report-pdf", label: "Full report print/PDF" },
  { id: "download-education-md", label: "Methods and rationale Markdown" },
  { id: "download-education-docx", label: "Methods and rationale DOCX" },
  { id: "download-results-summary", label: "Results summary Markdown" },
  { id: "download-modeling-report-md", label: "Modeling report Markdown" },
  { id: "download-modeling-report-docx", label: "Modeling report DOCX" },
  { id: "download-modeling-data", label: "Modeling data ZIP" },
  { id: "download-all", label: "Download All ZIP" },
] as const;

/** Additional file captured by Download All without a standalone download button. */
export const BUNDLE_ONLY_EXPORTS = [{ filename: "data_quality_report_print.html", label: "Data quality print HTML" }] as const;
