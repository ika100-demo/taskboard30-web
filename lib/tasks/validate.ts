import { TITLE_MAX_LENGTH, TITLE_REQUIRED, TITLE_TOO_LONG } from "./messages";
import type { FieldErrors } from "./types";

export function validateNewTask(input: {
  title?: unknown;
  due_date?: unknown;
}): FieldErrors {
  if (typeof input.title !== "string" || input.title.trim() === "") {
    return { title: TITLE_REQUIRED };
  }
  if (input.title.trim().length > TITLE_MAX_LENGTH) {
    return { title: TITLE_TOO_LONG };
  }
  return {};
}
