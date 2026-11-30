export type Task = { id: string; title: string; due_date: string | null };
export type NewTask = { title: string; due_date: string | null };
export type FieldErrors = Partial<Record<"title" | "due_date", string>>;
export type ListResult = { kind: "ok"; tasks: Task[] } | { kind: "failed" };
export type CreateResult =
  | { kind: "created"; task: Task }
  | { kind: "invalid"; fields: FieldErrors }
  | { kind: "limit" }
  | { kind: "failed" };
export type CreateTask = (input: NewTask) => Promise<CreateResult>;
