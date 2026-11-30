# Design — 001 Task board start page that lists and creates tasks

## Decisions

- **The browser never calls the Task API.** The start page is an async Server Component that loads `GET {API_URL}/tasks` before it renders; the form calls a Server Action (`app/actions.ts`) that sends `POST {API_URL}/tasks` from the server. `API_URL` stays a server-only variable (spec "Notes for this repo"), no route handler and no `NEXT_PUBLIC_*` is needed, and the cluster-internal address never reaches the browser.
- **One HTTP client module, `lib/tasks/api.ts`, never throws to its callers.** It turns every outcome (status, unreadable body, refused connection, 5 s timeout, missing `API_URL`) into a typed result, so the page and the form only switch on a `kind` and the contract's error rules live in one place (AC-001.5..8).
- **Response interpretation is a pure function (`lib/tasks/responses.ts`).** `toListResult(status, body)` and `toCreateResult(status, body)` hold the mapping of the contract's Errors section; `api.ts` only does the transport. This makes the mapping testable without a network and lets the contract adapter drive the real mapping.
- **The client component receives the create function as a prop** (`createTask: CreateTask`). The page passes the Server Action; tests and `tests/contract/adapter.ts` pass a fake that returns `toCreateResult(status, body)`. No module mocking is needed to test the form.
- **Controlled inputs with `onSubmit` + `preventDefault`, not `<form action>`.** React 19 resets uncontrolled forms after a form action, which would lose the entered values that AC-001.4, -001.5, -001.7, -001.8 require to stay.
- **Validation before sending is shared code** (`lib/tasks/validate.ts`), with the exact texts of the contract; the title is trimmed for checking only and sent as typed (AC-001.3, AC-001.4).
- **`/api/ready` does not check the Task API.** The board must keep rendering (with the load message) while the API is down (AC-001.6); taking the web pods out of service would hide that message behind a gateway error.
- **No retry, 5 s timeout per call** via `AbortSignal.timeout(5000)`; `cache: "no-store"` on both calls so the list is never served from Next's fetch cache (AC-001.1, AC-001.6).
- **The template's start page is replaced**; `FeatureCard`, `icons.tsx` and the hero styles are deleted, because `vitest` coverage includes every file under `app/` and unused template files would pull it under the 80 % gate.
- No ADR: the server-side-only access to the API is fixed by the system plan's notes for this repo; the rest is local to this feature.

## Modules

| Module | Responsibility | New / changed |
|---|---|---|
| `lib/tasks/types.ts` | `Task`, `NewTask`, `FieldErrors`, `ListResult`, `CreateResult`, `CreateTask` types | new |
| `lib/tasks/messages.ts` | every user-facing text of the spec as constants | new |
| `lib/tasks/validate.ts` | `validateNewTask(input)`: the board's own title checks | new |
| `lib/tasks/responses.ts` | `toListResult`, `toCreateResult`: contract status/body to result | new |
| `lib/tasks/api.ts` | `listTasks()`, `createTask(input)`: fetch to `API_URL` with 5 s timeout, logs failures | new |
| `app/actions.ts` | `"use server"` `createTaskAction(input)`: delegates to `createTask` | new |
| `app/_components/task-board.tsx` | `"use client"` form + list: validation, submit, messages, focus, append | new |
| `app/page.tsx` | async Server Component: loads tasks, renders `<TaskBoard>` | changed (template content replaced) |
| `app/globals.css` | field, message, task list styles; hero/feature-card styles removed | changed |
| `tests/contract/adapter.ts` | wires the contract check to `validateNewTask` and `<TaskBoard>` | changed |
| `docs/env-vars.md` | documents `API_URL` | changed |

## Contract

### Upstream (Task API, binding from the system plan)

As in spec.md "Contract": `GET /tasks` → `200 Task[]` | `503`; `POST /tasks` body `{"title": string, "due_date": "YYYY-MM-DD" | null}` → `201 Task` | `422 {"detail": [{"loc", "type", "msg"}]}` | `507` | `503`. The board always sends `due_date` (a string or `null`), never omits it.

### Internal module interfaces (acceptance tests are written against these)

```ts
// lib/tasks/types.ts
export type Task = { id: string; title: string; due_date: string | null };
export type NewTask = { title: string; due_date: string | null };          // title as typed; "" date -> null
export type FieldErrors = Partial<Record<"title" | "due_date", string>>;   // {} = valid
export type ListResult = { kind: "ok"; tasks: Task[] } | { kind: "failed" };
export type CreateResult =
  | { kind: "created"; task: Task }
  | { kind: "invalid"; fields: FieldErrors }   // 422
  | { kind: "limit" }                          // 507
  | { kind: "failed" };                        // everything else
export type CreateTask = (input: NewTask) => Promise<CreateResult>;
```

```ts
// lib/tasks/messages.ts — exact texts
TITLE_REQUIRED   = "Title is required"
TITLE_TOO_LONG   = "Title can have at most 200 characters"
NO_TASKS         = "No tasks yet"
NO_DUE_DATE      = "No due date"
LOAD_FAILED      = "Tasks could not be loaded. Please try again later."
SAVE_FAILED      = "The task could not be saved. Please try again later."
LIMIT_REACHED    = "The task limit of 1000 is reached."
TITLE_MAX_LENGTH = 200
```

```ts
// lib/tasks/validate.ts
export function validateNewTask(input: { title?: unknown; due_date?: unknown }): FieldErrors;
//   title not a string, or title.trim() === ""  -> { title: TITLE_REQUIRED }
//   title.trim().length > 200                   -> { title: TITLE_TOO_LONG }   (trimmed length; 200 x "x" is valid, 201 is not)
//   otherwise                                   -> {}
//   due_date is never checked here (a date input cannot produce an invalid one).
```

```ts
// lib/tasks/responses.ts
export function toListResult(status: number, body: unknown): ListResult;
//   status 200 and body is an array -> { kind: "ok", tasks: body }; anything else -> { kind: "failed" }
export function toCreateResult(status: number, body: unknown): CreateResult;
//   201 with an object body                     -> { kind: "created", task: body }
//   422 with body.detail an array               -> each item: field = Array.isArray(loc) ? loc.at(-1) : loc;
//        keep items whose field is "title" or "due_date"; first msg per field wins
//        -> { kind: "invalid", fields } when at least one field matched, else { kind: "failed" }
//   507                                         -> { kind: "limit" }
//   anything else (503, 500, 4xx, 201/422 with an unreadable body) -> { kind: "failed" }
```

```ts
// lib/tasks/api.ts (server only; never imported by a client component)
export const API_TIMEOUT_MS = 5000;
export async function listTasks(): Promise<ListResult>;
//   fetch(`${API_URL}/tasks`, { cache: "no-store", signal: AbortSignal.timeout(5000) })
export async function createTask(input: NewTask): Promise<CreateResult>;
//   fetch(`${API_URL}/tasks`, { method: "POST", headers: {"content-type": "application/json"},
//         body: JSON.stringify({ title: input.title, due_date: input.due_date }), cache: "no-store",
//         signal: AbortSignal.timeout(5000) })
// API_URL read from process.env at call time; a trailing "/" is stripped. Unset API_URL, a thrown fetch
// (refused, DNS, abort/timeout) or a body that is not JSON -> { kind: "failed" }.
// Every failed / limit outcome logs one logger.warn("tasks api call failed", { op: "list"|"create", status?, reason }),
// never the title.
```

```ts
// app/actions.ts
"use server";
export async function createTaskAction(input: NewTask): Promise<CreateResult>; // = createTask(input)
```

```tsx
// app/_components/task-board.tsx
"use client";
export type TaskBoardProps = { initialTasks: Task[] | null; createTask: CreateTask }; // null = load failed
export function TaskBoard(props: TaskBoardProps): JSX.Element;
```

```tsx
// app/page.tsx
export const dynamic = "force-dynamic";
export default async function HomePage(): Promise<JSX.Element>;
//   const r = await listTasks();
//   <main id="main-content"><h1>Task board</h1>
//     <TaskBoard initialTasks={r.kind === "ok" ? r.tasks : null} createTask={createTaskAction} /></main>
```

### DOM contract of the board (from ux.md; tests query by these)

| Element | Role / attributes | Text |
|---|---|---|
| Heading | `h1` | `Task board` |
| Section "New task" | `section[aria-labelledby]` → `h2` | `New task` |
| Title input | `input[type=text][name=title][id=task-title]`, label `Title`, no `maxLength` | — |
| Title message | `p#task-title-error`; input gets `aria-invalid="true"` + `aria-describedby="task-title-error"` while shown | the message |
| Date input | `input[type=date][name=due_date][id=task-due-date]`, label `Due date (optional)` | — |
| Date message | `p#task-due-date-error`, same aria wiring | the message |
| Form message | `[role=alert]` inside the form, directly above the button, only when shown | `SAVE_FAILED` or `LIMIT_REACHED` |
| Submit button | `button[type=submit]` | `Add task`; `Adding…` and `disabled` while pending |
| Success status | `[role=status]`, visually hidden | `Task added: <title>` |
| Section "Tasks" | `section[aria-labelledby]` → `h2` | `Tasks` |
| List | `ol`, one `li` per task in order; title, then `<time dateTime="YYYY-MM-DD">YYYY-MM-DD</time>` or text `No due date` | — |
| Empty | `p` in the Tasks section, instead of the list | `No tasks yet` |
| Load error | `p[role=alert]` in the Tasks section, instead of the list | `LOAD_FAILED` |

Submit flow (pseudocode):

```
onSubmit(e): e.preventDefault(); clear all messages
  errors = validateNewTask({ title })
  if errors.title: show it; focus title; return                 // AC-001.4, no request
  pending = true
  try   r = await createTask({ title, due_date: date || null })
  catch r = { kind: "failed" }                                  // server action unreachable
  pending = false
  created -> tasks = [...(tasks ?? []), r.task]; title = date = ""; status = "Task added: "+title; focus title   // AC-001.3
  invalid -> show r.fields; focus first field with a message (title before due_date)                          // AC-001.5
  limit   -> form message LIMIT_REACHED; focus button                                                         // AC-001.8
  failed  -> form message SAVE_FAILED; focus button                                                           // AC-001.7
```

When the load failed (`initialTasks === null`) the load error stays; tasks added since appear in a list below it (ux.md States).

### Testing seams (for the testers)

- Unit/acceptance tests (Vitest, jsdom): stub `globalThis.fetch` (`vi.stubGlobal`) and set `process.env.API_URL` to test `listTasks`, `createTask`, `createTaskAction` and `render(await HomePage())`; render `<TaskBoard initialTasks={...} createTask={vi.fn()} />` for the form.
- Suggested acceptance test files (not edited by coders): `tests/tasks-api.test.ts`, `tests/task-board.test.tsx`, `tests/task-page.test.tsx`. `tests/page.test.tsx`, `e2e/home.spec.ts` and `e2e/smoke.spec.ts` are template tests that the plan's t4 rewrites; do not put criterion tests in them.
- `e2e` runs the built app without a Task API (`API_URL` unset), so in Playwright the page shows `LOAD_FAILED`; criterion e2e tests that need data must stub the API themselves.

## Data

None in this repo; tasks live in the Task API. The board holds the list only in client state for the open page.

## Configuration

| Variable | Default | Description |
|---|---|---|
| `API_URL` | _(unset: list shows the load error, saves fail)_ | Base URL of the Task API, server side only (`http://taskboard30-api` in the cluster, set by the gitops repo). |
