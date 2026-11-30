import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const API = "http://task-api.test";

// Dynamic path: a missing module fails the test that needs it, not the whole file.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- module shape is unknown until the code exists
const load = (path: string): Promise<any> => import(/* @vite-ignore */ path.replace("@/", "../"));

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  process.env.API_URL = API;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// A fetch that never answers and only ends when the signal it was given aborts.
// AbortSignal.timeout is routed through the fake clock so either way of limiting the call is measured.
function useHangingFetch() {
  vi.useFakeTimers();
  vi.spyOn(AbortSignal, "timeout").mockImplementation((ms: number) => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException("timed out", "TimeoutError")), ms);
    return controller.signal;
  });
  const fetchMock = vi.fn((_url: unknown, init?: RequestInit) => {
    return new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      if (!signal) return; // no limit given: stays pending forever
      const fail = () => reject(signal.reason ?? new DOMException("aborted", "AbortError"));
      if (signal.aborted) fail();
      else signal.addEventListener("abort", fail);
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function settlesAfter(call: Promise<unknown>, ms: number) {
  let settled = false;
  void call.then(
    () => (settled = true),
    () => (settled = true),
  );
  await vi.advanceTimersByTimeAsync(ms - 1);
  const early = settled;
  await vi.advanceTimersByTimeAsync(1);
  return { early, late: settled };
}

describe("listTasks", () => {
  it("AC-001.1 reads GET {API_URL}/tasks and keeps the API order", async () => {
    const tasks = [
      { id: "b", title: "Second", due_date: null },
      { id: "a", title: "First", due_date: "2026-12-24" },
    ];
    const fetchMock = vi.fn().mockResolvedValue(json(200, tasks));
    vi.stubGlobal("fetch", fetchMock);
    const { listTasks } = await load("@/lib/tasks/api");
    expect(await listTasks()).toEqual({ kind: "ok", tasks });
    expect(String(fetchMock.mock.calls[0][0])).toBe(`${API}/tasks`);
  });

  it("AC-001.2 treats 200 with an empty array as an empty list", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, [])));
    const { listTasks } = await load("@/lib/tasks/api");
    expect(await listTasks()).toEqual({ kind: "ok", tasks: [] });
  });

  it("AC-001.6 fails on no connection, timeout and any status but 200", async () => {
    const { listTasks } = await load("@/lib/tasks/api");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    expect(await listTasks()).toEqual({ kind: "failed" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("timed out", "TimeoutError")));
    expect(await listTasks()).toEqual({ kind: "failed" });
    for (const status of [503, 500, 404, 201]) {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(status, [])));
      expect(await listTasks()).toEqual({ kind: "failed" });
    }
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, { not: "an array" })));
    expect(await listTasks()).toEqual({ kind: "failed" });
  });
});

describe("request time limit", () => {
  it("AC-001.6 gives up on the GET after 5 seconds", async () => {
    const fetchMock = useHangingFetch();
    const { listTasks } = await load("@/lib/tasks/api");
    const call = listTasks();
    expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
    expect(await settlesAfter(call, 5000)).toEqual({ early: false, late: true });
    expect(await call).toEqual({ kind: "failed" });
  });

  it("AC-001.7 gives up on the POST after 5 seconds", async () => {
    const fetchMock = useHangingFetch();
    const { createTask } = await load("@/lib/tasks/api");
    const call = createTask({ title: "x", due_date: null });
    expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
    expect(await settlesAfter(call, 5000)).toEqual({ early: false, late: true });
    expect(await call).toEqual({ kind: "failed" });
  });
});

describe("createTask", () => {
  it("AC-001.3 sends POST {API_URL}/tasks with title and due_date and returns the created task", async () => {
    const task = { id: "1", title: "Buy milk", due_date: "2026-12-24" };
    const fetchMock = vi.fn().mockResolvedValue(json(201, task));
    vi.stubGlobal("fetch", fetchMock);
    const { createTask } = await load("@/lib/tasks/api");
    expect(await createTask({ title: "Buy milk", due_date: "2026-12-24" })).toEqual({ kind: "created", task });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(`${API}/tasks`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ title: "Buy milk", due_date: "2026-12-24" });
  });

  it("AC-001.3 sends due_date null when no date is given", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(201, { id: "1", title: "Buy milk", due_date: null }));
    vi.stubGlobal("fetch", fetchMock);
    const { createTask } = await load("@/lib/tasks/api");
    await createTask({ title: "Buy milk", due_date: null });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ title: "Buy milk", due_date: null });
  });

  it("AC-001.5 maps 422 items to the field their loc ends with, keeping the first msg per field", async () => {
    const body = {
      detail: [
        { loc: ["body", "title"], type: "title-required", msg: "Title is required" },
        { loc: ["body", "title"], type: "other", msg: "ignored second" },
        { loc: ["body", "due_date"], type: "due-date-format", msg: "Due date must be a date in the form YYYY-MM-DD" },
      ],
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(422, body)));
    const { createTask } = await load("@/lib/tasks/api");
    expect(await createTask({ title: "x", due_date: null })).toEqual({
      kind: "invalid",
      fields: { title: "Title is required", due_date: "Due date must be a date in the form YYYY-MM-DD" },
    });
  });

  it("AC-001.5 accepts a plain string loc", async () => {
    const body = { detail: [{ loc: "title", type: "title-max", msg: "Title can have at most 200 characters" }] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(422, body)));
    const { createTask } = await load("@/lib/tasks/api");
    expect(await createTask({ title: "x", due_date: null })).toEqual({
      kind: "invalid",
      fields: { title: "Title can have at most 200 characters" },
    });
  });

  it("AC-001.8 maps 507 to the limit result", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(507, { detail: "Task limit of 1000 reached" })));
    const { createTask } = await load("@/lib/tasks/api");
    expect(await createTask({ title: "x", due_date: null })).toEqual({ kind: "limit" });
  });

  it("AC-001.7 fails on no connection, timeout, 503, unlisted status and unreadable body", async () => {
    const { createTask } = await load("@/lib/tasks/api");
    const input = { title: "x", due_date: null };
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    expect(await createTask(input)).toEqual({ kind: "failed" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("timed out", "TimeoutError")));
    expect(await createTask(input)).toEqual({ kind: "failed" });
    for (const status of [503, 500, 404, 418]) {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(status, { detail: "nope" })));
      expect(await createTask(input)).toEqual({ kind: "failed" });
    }
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>", { status: 201 })));
    expect(await createTask(input)).toEqual({ kind: "failed" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(422, { detail: "not a list" })));
    expect(await createTask(input)).toEqual({ kind: "failed" });
  });
});

describe("createTaskAction", () => {
  it("AC-001.3 posts to the Task API on the server side", async () => {
    const task = { id: "1", title: "Buy milk", due_date: null };
    const fetchMock = vi.fn().mockResolvedValue(json(201, task));
    vi.stubGlobal("fetch", fetchMock);
    const { createTaskAction } = await load("@/app/actions");
    expect(await createTaskAction({ title: "Buy milk", due_date: null })).toEqual({ kind: "created", task });
    expect(String(fetchMock.mock.calls[0][0])).toBe(`${API}/tasks`);
  });
});

describe("validateNewTask", () => {
  it("AC-001.4 rejects an empty title and a title of only spaces", async () => {
    const { validateNewTask } = await load("@/lib/tasks/validate");
    expect(validateNewTask({ title: "" })).toEqual({ title: "Title is required" });
    expect(validateNewTask({ title: "   " })).toEqual({ title: "Title is required" });
  });

  it("AC-001.4 rejects a title over 200 characters and accepts exactly 200", async () => {
    const { validateNewTask } = await load("@/lib/tasks/validate");
    expect(validateNewTask({ title: "x".repeat(201) })).toEqual({ title: "Title can have at most 200 characters" });
    expect(validateNewTask({ title: "x".repeat(200) })).toEqual({});
    expect(validateNewTask({ title: "Buy milk" })).toEqual({});
  });
});
