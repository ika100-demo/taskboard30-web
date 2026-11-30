import { createTaskAction } from "@/app/actions";
import { listTasks } from "@/lib/tasks/api";

import { TaskBoard } from "./_components/task-board";

// The list is loaded on every request, never at build time.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const r = await listTasks();
  return (
    <main id="main-content">
      <h1>Task board</h1>
      <TaskBoard initialTasks={r.kind === "ok" ? r.tasks : null} createTask={createTaskAction} />
    </main>
  );
}
