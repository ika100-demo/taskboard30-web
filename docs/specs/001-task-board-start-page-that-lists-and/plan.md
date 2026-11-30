---
spec_id: 001-task-board-start-page-that-lists-and
shape: web-nextjs
spec_hash: e7043c97f92c
summary: Start page loads tasks from the Task API on the server and creates tasks through a server action
tasks:
  - id: t1
    title: Add task types, messages, title validation and response mapping
    files: [lib/tasks/types.ts, lib/tasks/messages.ts, lib/tasks/validate.ts, lib/tasks/responses.ts]
    covers: [AC-001.1, AC-001.4, AC-001.5, AC-001.6, AC-001.7, AC-001.8]
    parallel_safe: true
    depends_on: []
    done: true
  - id: t2
    title: Add Task API client and createTask server action
    files: [lib/tasks/api.ts, app/actions.ts, docs/env-vars.md]
    covers: [AC-001.1, AC-001.3, AC-001.5, AC-001.6, AC-001.7, AC-001.8]
    parallel_safe: true
    depends_on: [t1]
    done: true
  - id: t3
    title: Add TaskBoard client component and wire the contract adapter
    files: [app/_components/task-board.tsx, app/globals.css, tests/contract/adapter.ts]
    covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7, AC-001.8]
    parallel_safe: true
    depends_on: [t1]
    done: true
  - id: t4
    title: Replace the template start page with the task board
    files: [app/page.tsx, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, e2e/home.spec.ts, e2e/smoke.spec.ts]
    covers: [AC-001.1, AC-001.2, AC-001.3, AC-001.6]
    parallel_safe: true
    depends_on: [t2, t3]
    done: true
---

# Plan — 001 Task board start page that lists and creates tasks

Design and the binding module interfaces: [design.md](design.md). UX: [ux.md](ux.md).

Levels: t1 → t2, t3 (parallel, disjoint files) → t4.

## t1 — Add task types, messages, title validation and response mapping

**Files:** lib/tasks/types.ts, lib/tasks/messages.ts, lib/tasks/validate.ts, lib/tasks/responses.ts
**Covers:** AC-001.1, AC-001.4, AC-001.5, AC-001.6, AC-001.7, AC-001.8
**Goal:** the pure, framework-free core every other task builds on: the types, the exact user-facing texts, the board's own title checks and the mapping of every Task API status/body to a typed result, exactly as in design.md "Internal module interfaces".

**Implementation notes:**
- `types.ts`: `Task`, `NewTask`, `FieldErrors`, `ListResult`, `CreateResult`, `CreateTask` as in design.md.
- `messages.ts`: the constants with the exact texts (no trailing spaces; `Adding…` uses the ellipsis character and lives in the component, not here).
- `validate.ts`: `validateNewTask` checks the trimmed title; a missing or non-string title counts as empty; `due_date` is not checked.
- `responses.ts`: `toListResult` accepts only `200` + array; `toCreateResult` maps `201`, `422` (loc array → last element, plain string loc → itself; only `title`/`due_date`; first msg per field), `507`, else `failed`. Never throws on any `body` value.
- No imports from `next` or React; these modules are shared by server and client code.

**Done when:** `devbox run typecheck` and `devbox run lint` are clean; acceptance tests that exercise `validateNewTask`, `toListResult` and `toCreateResult` directly pass.

## t2 — Add Task API client and createTask server action

**Files:** lib/tasks/api.ts, app/actions.ts, docs/env-vars.md
**Covers:** AC-001.1, AC-001.3, AC-001.5, AC-001.6, AC-001.7, AC-001.8
**Goal:** the server-side transport to `API_URL`: `listTasks()` and `createTask(input)` with a 5 s timeout, no retry and no cache, returning the results of t1's mapping and never throwing; `createTaskAction` exposes `createTask` as a Server Action.

**Implementation notes:**
- Read `process.env.API_URL` at call time (not at module load), strip a trailing `/`; unset → `failed` plus one `logger.warn`.
- `fetch` with `cache: "no-store"` and `signal: AbortSignal.timeout(API_TIMEOUT_MS)`; POST body is exactly `{"title": <as typed>, "due_date": <string|null>}` with `content-type: application/json`.
- Parse the body with `res.json()` inside try/catch; an unreadable body passes `undefined` to the mapper (→ `failed`).
- Catch every thrown error (refused, DNS, `TimeoutError`/`AbortError`) → `failed`.
- Log `failed` and `limit` outcomes through `@/lib/logger` (`logger.warn("tasks api call failed", { op, status, reason })`), never the title.
- `app/actions.ts` starts with `"use server"` and exports only the async `createTaskAction`.
- `docs/env-vars.md`: add `API_URL` to "Core" (server side only, no default, `http://taskboard30-api` in the cluster, unset → load error / save error); state it must never be a `NEXT_PUBLIC_` variable.

**Done when:** acceptance tests for `listTasks`, `createTask` and `createTaskAction` with a stubbed `fetch` pass (request URL/body of AC-001.3, the 200/[]/503/timeout/refused outcomes of AC-001.6, and 201/422/507/503/unlisted/timeout outcomes of AC-001.3, -001.5, -001.7, -001.8); typecheck and lint clean.

## t3 — Add TaskBoard client component and wire the contract adapter

**Files:** app/_components/task-board.tsx, app/globals.css, tests/contract/adapter.ts
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7, AC-001.8
**Goal:** the `"use client"` `TaskBoard` with the "New task" form and the "Tasks" section, following ux.md and design.md's DOM contract and submit flow, receiving `initialTasks` (`null` = load failed) and `createTask` as props; and the contract check wired to it.

**Implementation notes:**
- Controlled `title` and `due_date` inputs; `<form noValidate onSubmit>` with `preventDefault` (no `<form action>`, which would reset the values).
- Every submit clears earlier messages first, then runs `validateNewTask`; on an error no `createTask` call is made.
- Pending state: button text `Adding…`, `disabled`; a rejected `createTask` promise counts as `failed`.
- Result handling and focus as in design.md pseudocode; success appends `r.task` (also from the empty or load-error state), empties both fields, sets the `role="status"` text.
- Tasks section shows exactly one of: `ol` of tasks, `No tasks yet`, or the `role="alert"` load error (plus the list of added tasks below it after a success).
- Field messages with ids `task-title-error` / `task-due-date-error`, `aria-invalid` and `aria-describedby` only while shown; warning icon `aria-hidden="true"` before each message.
- `globals.css`: field, invalid-field (thicker border), message, task list (title wraps, date right-aligned on wide and below on narrow screens), visually-hidden styles using existing tokens; remove only the rules no other file uses once the template page goes (`.hero*`, `.eyebrow`, `.dot`, `.grid`, `.card*`, `.steps`); keep `.lead`, `.actions`, `.state*`, `.section*`, `.btn*` (used by `not-found.tsx`, `error.tsx` and the board).
- `tests/contract/adapter.ts`: `base` → `{ title: "Buy milk", due_date: null }`; `validate` → `validateNewTask(body)`; `showResponse` renders `<TaskBoard initialTasks={[]} createTask={async () => toCreateResult(status, body)} />`, types `Buy milk`, submits, waits for the button to read `Add task` again, returns `{ fields: { title?, due_date? } read from the two message ids, form: text of the form's role=alert }` and unmounts.

**Done when:** `tests/contract.test.ts` passes; acceptance tests that render `TaskBoard` with a fake `createTask` pass for AC-001.1, -001.2, -001.3 (append, fields emptied, no navigation), -001.4, -001.5, -001.6 (load error from `initialTasks={null}`), -001.7, -001.8; typecheck and lint clean.

## t4 — Replace the template start page with the task board

**Files:** app/page.tsx, app/_components/feature-card.tsx, app/_components/icons.tsx, tests/page.test.tsx, e2e/home.spec.ts, e2e/smoke.spec.ts
**Covers:** AC-001.1, AC-001.2, AC-001.3, AC-001.6
**Goal:** `/` becomes the task board: an async Server Component that awaits `listTasks()` and renders `<main id="main-content">`, the `Task board` h1 and `<TaskBoard>` with the Server Action; the template's start page, its components and its tests go.

**Implementation notes:**
- `export const dynamic = "force-dynamic"` so the list is loaded on every request, never at build time.
- Pass `initialTasks={r.kind === "ok" ? r.tasks : null}` and `createTask={createTaskAction}`.
- Delete `app/_components/feature-card.tsx` and `app/_components/icons.tsx` (no longer used; coverage includes all of `app/`).
- Rewrite `tests/page.test.tsx` for the new page (main landmark id, one h1 `Task board`, h2s `New task` and `Tasks`) with a stubbed `fetch` and `render(await HomePage())`.
- Rewrite `e2e/home.spec.ts`: h1 `Task board` and landmarks; drop the "Check health" link test (no such link any more; keep the `/api/health` request check); keep the 404 and phone-width tests.
- `e2e/smoke.spec.ts`: keep it read-only (`@smoke`, no `@writes`): the start page loads, h1 `Task board`, and the Tasks section shows either a task list or `No tasks yet`.

**Done when:** `devbox run test` passes with the coverage gate, `devbox run quality` is clean, `devbox run e2e` passes, and the acceptance tests that render the page (AC-001.1, -001.2, -001.6 with a stubbed `fetch`) pass.
