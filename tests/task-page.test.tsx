import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const API = "http://task-api.test";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

// Dynamic path: a missing module fails the test that needs it, not the whole file.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- module shape is unknown until the code exists
const load = (path: string): Promise<any> => import(/* @vite-ignore */ path.replace("@/", "../"));

async function renderPage() {
  const { default: HomePage } = await load("@/app/page");
  render(await HomePage());
}

beforeEach(() => {
  process.env.API_URL = API;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("start page", () => {
  it("AC-001.1 lists every task from GET {API_URL}/tasks in API order", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      json(200, [
        { id: "1", title: "Write spec", due_date: "2026-12-24" },
        { id: "2", title: "Ship it", due_date: null },
      ]),
    );
    vi.stubGlobal("fetch", fetchMock);
    await renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Task board" })).toBeInTheDocument();
    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Write spec");
    expect(items[0]).toHaveTextContent("2026-12-24");
    expect(items[1]).toHaveTextContent("Ship it");
    expect(items[1]).toHaveTextContent("No due date");
    expect(String(fetchMock.mock.calls[0][0])).toBe(`${API}/tasks`);
  });

  it("AC-001.2 shows No tasks yet and the create form for an empty list", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, [])));
    await renderPage();
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
    expect(screen.getByLabelText("Due date (optional)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add task" })).toBeInTheDocument();
  });

  it.each([
    ["no connection", () => vi.fn().mockRejectedValue(new TypeError("fetch failed"))],
    ["a timeout", () => vi.fn().mockRejectedValue(new DOMException("timed out", "TimeoutError"))],
    ["status 503", () => vi.fn().mockResolvedValue(json(503, { detail: "Task storage is unavailable" }))],
    ["status 500", () => vi.fn().mockResolvedValue(json(500, {}))],
  ])("AC-001.6 shows the load message instead of the list on %s", async (_name, makeFetch) => {
    vi.stubGlobal("fetch", makeFetch());
    await renderPage();
    expect(screen.getByText("Tasks could not be loaded. Please try again later.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
  });

  it("AC-001.6 shows the load message when the API does not answer within 5 seconds", async () => {
    vi.useFakeTimers();
    vi.spyOn(AbortSignal, "timeout").mockImplementation((ms: number) => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(new DOMException("timed out", "TimeoutError")), ms);
      return controller.signal;
    });
    const fetchMock = vi.fn((_url: unknown, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        if (!signal) return;
        signal.addEventListener("abort", () => reject(signal.reason ?? new DOMException("aborted", "AbortError")));
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const { default: HomePage } = await load("@/app/page");
    const pending = Promise.resolve(HomePage());
    let done = false;
    void pending.then(() => (done = true));
    await vi.advanceTimersByTimeAsync(4999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
    render(await pending);
    expect(screen.getByText("Tasks could not be loaded. Please try again later.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("AC-001.6 still renders when API_URL is unset", async () => {
    delete process.env.API_URL;
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("invalid url")));
    await renderPage();
    expect(screen.getByText("Tasks could not be loaded. Please try again later.")).toBeInTheDocument();
  });
});
