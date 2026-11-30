// Project-owned: wires the contract check (tests/contract.test.ts) to the TaskBoard form (spec 110).
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";

import { TaskBoard } from "@/app/_components/task-board";
import type { ContractAdapter } from "@/lib/contract/engine";
import { toCreateResult } from "@/lib/tasks/responses";
import { validateNewTask } from "@/lib/tasks/validate";

export const adapter: ContractAdapter = {
  base: () => ({ title: "Buy milk", due_date: null }),
  validate: (_endpoint, body) => validateNewTask(body) as Record<string, string>,
  showResponse: async (_endpoint, response) => {
    const { container, unmount } = render(
      createElement(TaskBoard, {
        initialTasks: [],
        createTask: async () => toCreateResult(response.status, response.body),
      }),
    );
    try {
      fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Buy milk" } });
      fireEvent.click(screen.getByRole("button", { name: "Add task" }));
      await waitFor(() => {
        if (!screen.queryByRole("button", { name: "Add task" })) throw new Error("still pending");
      });
      const fields: Record<string, string> = {};
      const title = container.querySelector("#task-title-error")?.textContent;
      const due = container.querySelector("#task-due-date-error")?.textContent;
      if (title) fields.title = title;
      if (due) fields.due_date = due;
      const form = container.querySelector("form [role=alert]")?.textContent ?? undefined;
      return { fields, form };
    } finally {
      unmount();
    }
  },
};
