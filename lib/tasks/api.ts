import { logger } from "@/lib/logger";

import { toCreateResult, toListResult } from "./responses";
import type { CreateResult, ListResult, NewTask } from "./types";

export const API_TIMEOUT_MS = 5000;

type Op = "list" | "create";
type Call = { ok: true; status: number; body: unknown } | { ok: false };

function baseUrl(): string | undefined {
  const raw = process.env.API_URL?.trim();
  if (!raw) return undefined;
  return raw.replace(/\/$/, "");
}

async function call(op: Op, init: RequestInit): Promise<Call> {
  const base = baseUrl();
  if (!base) {
    logger.warn("tasks api call failed", { op, reason: "API_URL is not set" });
    return { ok: false };
  }
  let res: Response;
  try {
    res = await fetch(`${base}/tasks`, {
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
  } catch (error) {
    logger.warn("tasks api call failed", {
      op,
      reason: error instanceof Error ? error.name : "fetch error",
    });
    return { ok: false };
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = undefined;
  }
  return { ok: true, status: res.status, body };
}

export async function listTasks(): Promise<ListResult> {
  const r = await call("list", {});
  if (!r.ok) return { kind: "failed" };
  const result = toListResult(r.status, r.body);
  if (result.kind === "failed") {
    logger.warn("tasks api call failed", { op: "list", status: r.status, reason: "unexpected response" });
  }
  return result;
}

export async function createTask(input: NewTask): Promise<CreateResult> {
  const r = await call("create", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: input.title, due_date: input.due_date }),
  });
  if (!r.ok) return { kind: "failed" };
  const result = toCreateResult(r.status, r.body);
  if (result.kind === "failed" || result.kind === "limit") {
    logger.warn("tasks api call failed", {
      op: "create",
      status: r.status,
      reason: result.kind === "limit" ? "task limit reached" : "unexpected response",
    });
  }
  return result;
}
