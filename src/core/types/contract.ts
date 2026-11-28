import { z } from "zod";

export class ContractViolationError extends Error {
  readonly contractName: string;
  readonly issues: readonly z.ZodIssue[];

  constructor(contractName: string, issues: readonly z.ZodIssue[]) {
    super();
    this.contractName = contractName;
    this.issues = issues;
    const details = issues.slice(0, 3).map((issue) => `${issue.path.join(".") || "<root>"}: ${issue.message}`).join("\n");
    this.message = `Internal consistency check failed (${contractName})${details ? `\n${details}` : ""}`;
    this.name = "ContractViolationError";
  }
}

export function assertContract<T>(schema: z.ZodType<T>, value: unknown, contractName: string): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new ContractViolationError(contractName, parsed.error.issues);
  return value as T;
}

export function parseContract<T>(schema: z.ZodType<T>, value: unknown, contractName: string): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new ContractViolationError(contractName, parsed.error.issues);
  return parsed.data;
}
