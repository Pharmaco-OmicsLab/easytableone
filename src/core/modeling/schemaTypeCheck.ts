import type { z } from "zod";
import { ModelingResultsSchema } from "./schemas";
import type { ModelingResults } from "./types";

type Assert<T extends true> = T;
type SchemaResult = z.infer<typeof ModelingResultsSchema>;
export type SchemaMatchesModel = Assert<SchemaResult extends ModelingResults ? true : false>;
export type ModelMatchesSchema = Assert<ModelingResults extends SchemaResult ? true : false>;
