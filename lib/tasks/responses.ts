import type { CreateResult, FieldErrors, ListResult, Task } from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function toListResult(status: number, body: unknown): ListResult {
  if (status === 200 && Array.isArray(body)) {
    return { kind: "ok", tasks: body as Task[] };
  }
  return { kind: "failed" };
}

export function toCreateResult(status: number, body: unknown): CreateResult {
  if (status === 201 && isRecord(body)) {
    return { kind: "created", task: body as Task };
  }
  if (status === 422 && isRecord(body) && Array.isArray(body.detail)) {
    const fields: FieldErrors = {};
    for (const item of body.detail as unknown[]) {
      if (!isRecord(item)) continue;
      const field: unknown = Array.isArray(item.loc)
        ? (item.loc as unknown[]).at(-1)
        : item.loc;
      if (
        (field === "title" || field === "due_date") &&
        typeof item.msg === "string" &&
        fields[field] === undefined
      ) {
        fields[field] = item.msg;
      }
    }
    return Object.keys(fields).length > 0
      ? { kind: "invalid", fields }
      : { kind: "failed" };
  }
  if (status === 507) return { kind: "limit" };
  return { kind: "failed" };
}
