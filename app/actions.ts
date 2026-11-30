"use server";

import { createTask } from "@/lib/tasks/api";
import type { CreateResult, NewTask } from "@/lib/tasks/types";

export async function createTaskAction(input: NewTask): Promise<CreateResult> {
  return createTask(input);
}
