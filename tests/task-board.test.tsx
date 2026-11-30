import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { CreateResult, CreateTask, Task } from "@/lib/tasks/types";

// Dynamic path: a missing module fails the test that needs it, not the whole file.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- module shape is unknown until the code exists
const load = (path: string): Promise<any> => import(/* @vite-ignore */ path.replace("@/", "../"));

async function renderBoard(initialTasks: Task[] | null, createTask: CreateTask = vi.fn()) {
  const { TaskBoard } = await load("@/app/_components/task-board");
  render(<TaskBoard initialTasks={initialTasks} createTask={createTask} />);
  return createTask;
}

function titleInput() {
  return screen.getByLabelText("Title") as HTMLInputElement;
}
function dateInput() {
  return screen.getByLabelText("Due date (optional)") as HTMLInputElement;
}
function submit() {
  fireEvent.click(screen.getByRole("button", { name: "Add task" }));
}
function fill(title: string, date = "") {
  fireEvent.change(titleInput(), { target: { value: title } });
  fireEvent.change(dateInput(), { target: { value: date } });
}
function listItems() {
  return within(screen.getByRole("list")).getAllByRole("listitem");
}

const TASKS: Task[] = [
  { id: "1", title: "Write spec", due_date: "2026-12-24" },
  { id: "2", title: "Ship it", due_date: null },
];

describe("TaskBoard list", () => {
  it("AC-001.1 lists every task in order with title and YYYY-MM-DD or No due date", async () => {
    await renderBoard(TASKS);
    const items = listItems();
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Write spec");
    expect(items[0]).toHaveTextContent("2026-12-24");
    expect(items[1]).toHaveTextContent("Ship it");
    expect(items[1]).toHaveTextContent("No due date");
    expect(items[0]).not.toHaveTextContent("No due date");
  });

  it("AC-001.2 shows No tasks yet and the create form for an empty list", async () => {
    await renderBoard([]);
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(titleInput()).toBeInTheDocument();
    expect(dateInput()).toHaveAttribute("type", "date");
    expect(screen.getByRole("button", { name: "Add task" })).toBeInTheDocument();
  });

  it("AC-001.6 shows the load message instead of the list when loading failed", async () => {
    await renderBoard(null);
    expect(screen.getByText("Tasks could not be loaded. Please try again later.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
  });
});

describe("TaskBoard create", () => {
  it("AC-001.3 sends the typed title and date, appends the task last and empties both fields", async () => {
    const created: CreateResult = { kind: "created", task: { id: "3", title: "Buy milk", due_date: "2026-12-24" } };
    const createTask = vi.fn().mockResolvedValue(created);
    await renderBoard(TASKS, createTask);
    fill("Buy milk", "2026-12-24");
    submit();
    await waitFor(() => expect(listItems()).toHaveLength(3));
    expect(createTask).toHaveBeenCalledWith({ title: "Buy milk", due_date: "2026-12-24" });
    const items = listItems();
    expect(items[2]).toHaveTextContent("Buy milk");
    expect(items[2]).toHaveTextContent("2026-12-24");
    expect(titleInput().value).toBe("");
    expect(dateInput().value).toBe("");
  });

  it("AC-001.3 sends due_date null for an empty date", async () => {
    const createTask = vi.fn().mockResolvedValue({ kind: "created", task: { id: "3", title: "Buy milk", due_date: null } });
    await renderBoard([], createTask);
    fill("Buy milk");
    submit();
    await waitFor(() => expect(screen.getByRole("list")).toBeInTheDocument());
    expect(createTask).toHaveBeenCalledWith({ title: "Buy milk", due_date: null });
    expect(screen.queryByText("No tasks yet")).not.toBeInTheDocument();
    const items = listItems();
    expect(items).toHaveLength(1);
    expect(items[items.length - 1]).toHaveTextContent("Buy milk");
    expect(items[items.length - 1]).toHaveTextContent("No due date");
    expect(titleInput().value).toBe("");
    expect(dateInput().value).toBe("");
  });

  it.each([
    ["an empty title", "", "Title is required"],
    ["only spaces", "   ", "Title is required"],
    ["more than 200 characters", "x".repeat(201), "Title can have at most 200 characters"],
  ])("AC-001.4 sends no request for %s and shows the message", async (_name, title, message) => {
    const createTask = vi.fn();
    await renderBoard(TASKS, createTask);
    fill(title, "2026-12-24");
    submit();
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(titleInput()).toHaveAccessibleDescription(message);
    expect(createTask).not.toHaveBeenCalled();
    expect(titleInput().value).toBe(title);
    expect(dateInput().value).toBe("2026-12-24");
    expect(listItems()).toHaveLength(2);
  });

  it("AC-001.5 shows each 422 message next to its field, keeps values and list", async () => {
    const createTask = vi.fn().mockResolvedValue({
      kind: "invalid",
      fields: { title: "Title is required", due_date: "Due date must be a date in the form YYYY-MM-DD" },
    });
    await renderBoard(TASKS, createTask);
    fill("Buy milk", "2026-12-24");
    submit();
    expect(await screen.findByText("Title is required")).toBeInTheDocument();
    expect(screen.getByText("Due date must be a date in the form YYYY-MM-DD")).toBeInTheDocument();
    expect(titleInput()).toHaveAccessibleDescription("Title is required");
    expect(dateInput()).toHaveAccessibleDescription("Due date must be a date in the form YYYY-MM-DD");
    expect(titleInput().value).toBe("Buy milk");
    expect(dateInput().value).toBe("2026-12-24");
    expect(listItems()).toHaveLength(2);
  });

  it.each([
    ["failed", "The task could not be saved. Please try again later."],
    ["limit", "The task limit of 1000 is reached."],
  ] as const)("AC-001.7 AC-001.8 shows the %s message, keeps values and list", async (kind, message) => {
    const createTask = vi.fn().mockResolvedValue({ kind });
    await renderBoard(TASKS, createTask);
    fill("Buy milk", "2026-12-24");
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(titleInput().value).toBe("Buy milk");
    expect(dateInput().value).toBe("2026-12-24");
    expect(listItems()).toHaveLength(2);
  });

  it("AC-001.7 shows the save message when the call itself throws", async () => {
    const createTask = vi.fn().mockRejectedValue(new Error("network"));
    await renderBoard(TASKS, createTask);
    fill("Buy milk");
    submit();
    expect(await screen.findByText("The task could not be saved. Please try again later.")).toBeInTheDocument();
    expect(titleInput().value).toBe("Buy milk");
  });
});
