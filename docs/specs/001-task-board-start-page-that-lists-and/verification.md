# Verification — 001 Task board start page that lists and creates tasks

**Result:** pass
**Commit:** f33914c · **Base:** b170e89 · **Trace:** 8/8 criteria named by tests

| Criterion | Verdict | Tests | Implementation | Notes |
|---|---|---|---|---|
| AC-001.1 | met | `tests/task-page.test.tsx::AC-001.1 lists every task from GET {API_URL}/tasks in API order`, `tests/task-board.test.tsx::AC-001.1 lists every task in order…`, `tests/tasks-api.test.ts::AC-001.1 reads GET {API_URL}/tasks and keeps the API order` | `lib/tasks/api.ts:25`, `lib/tasks/responses.ts:8`, `app/page.tsx:10-14`, `app/_components/task-board.tsx:191-205` | asserts URL, order, title, `2026-12-24`, `No due date`; API-order test uses a non-sorted input |
| AC-001.2 | met | `tests/task-page.test.tsx::AC-001.2 …`, `tests/task-board.test.tsx::AC-001.2 …`, `tests/tasks-api.test.ts::AC-001.2 …` | `app/_components/task-board.tsx:206-208`, `:120-173` | `No tasks yet`, no list, Title field, date field `type=date`, `Add task` button |
| AC-001.3 | met | `tests/task-board.test.tsx::AC-001.3 sends the typed title and date…`, `::AC-001.3 sends due_date null…`, `tests/tasks-api.test.ts::AC-001.3 sends POST…`, `::AC-001.3 sends due_date null…`, `::createTaskAction AC-001.3…` | `lib/tasks/api.ts:56-61`, `app/actions.ts:6`, `app/_components/task-board.tsx:71,86,92-97` | POST URL, method and parsed body (both date variants); task appended last; both fields `""`; `preventDefault` keeps the page |
| AC-001.4 | met | `tests/task-board.test.tsx::AC-001.4 sends no request for %s…` (empty, spaces, 201 chars), `tests/tasks-api.test.ts::AC-001.4 …` (two tests, 200 boundary) | `lib/tasks/validate.ts:8-13`, `app/_components/task-board.tsx:76-81,130-138` | `createTask` not called; message is the title field's accessible description; both values kept |
| AC-001.5 | met | `tests/task-board.test.tsx::AC-001.5 shows each 422 message next to its field…`, `tests/tasks-api.test.ts::AC-001.5 maps 422 items…`, `::AC-001.5 accepts a plain string loc` | `lib/tasks/responses.ts:18-36`, `app/_components/task-board.tsx:98-100,133-157` | `loc` array and string; msg tied to the field via `aria-describedby`; values and list (2 items) unchanged |
| AC-001.6 | met | `tests/task-page.test.tsx::AC-001.6 …` (no connection, timeout, 503, 500; 5 s fake-clock; unset `API_URL`), `tests/task-board.test.tsx::AC-001.6 …`, `tests/tasks-api.test.ts::AC-001.6 …` (two tests) | `lib/tasks/api.ts:18-36`, `lib/tasks/responses.ts:7-12`, `app/page.tsx:14`, `app/_components/task-board.tsx:185-190` | not settled at 4999 ms, settled at 5000 ms; no list rendered |
| AC-001.7 | met | `tests/task-board.test.tsx::AC-001.7 AC-001.8 shows the failed message…`, `::AC-001.7 shows the save message when the call itself throws`, `tests/tasks-api.test.ts::AC-001.7 fails on no connection, timeout, 503, unlisted status and unreadable body`, `::AC-001.7 gives up on the POST after 5 seconds` | `lib/tasks/api.ts:28-43,62-63`, `lib/tasks/responses.ts:38`, `app/_components/task-board.tsx:84-89,104-106,159-164` | exact text in `role=alert`; values kept |
| AC-001.8 | met | `tests/task-board.test.tsx::AC-001.7 AC-001.8 shows the limit message…`, `tests/tasks-api.test.ts::AC-001.8 maps 507 to the limit result` | `lib/tasks/responses.ts:37`, `app/_components/task-board.tsx:101-103` | exact text; values kept; list still 2 items |

## Non-goals

The spec lists no non-goals. No template-owned layout (header, footer, navigation) was changed: `app/layout.tsx` and the header/footer components are not in the diff; `app/globals.css` keeps `.site-header`, `.nav-*`, `.site-footer` rules and only drops the template hero/card rules. ✔

## Deviations from the plan

- `contract/001-persistent-tasks-and-web-task-board.json` is in no task's `files`: written by `/component:spec --from-plan`; acceptable.
- `docs/backlog.md` and the spec docs (`spec.md`, `design.md`, `plan.md`, `ux.md`) are in no task's `files`: spec workflow files; acceptable.
- `tests/task-board.test.tsx`, `tests/task-page.test.tsx`, `tests/tasks-api.test.ts` are in no task's `files`: acceptance tests from the red commit; acceptable.
- All tasks t1–t4 have `done: true`. ✔
- Every ux.md screen and state exists: empty, loaded, load error, submitting (`Adding…`, disabled), success (status `Task added: <title>`, list below the load error), title invalid, 422, limit, save error. ✔

## Contract

Matches `design.md`: the module interfaces (`types.ts`, `messages.ts`, `validate.ts`, `responses.ts`, `api.ts`, `actions.ts`, `TaskBoard` props, `page.tsx` with `dynamic = "force-dynamic"`) and the DOM contract (ids, labels, `aria-invalid`/`aria-describedby`, `role=alert`, `role=status`, `ol`/`time`). `API_URL` is server side only and documented in `docs/env-vars.md:11`. ✔

## Smoke test

`e2e/smoke.spec.ts` is read-only (`@smoke`, no `@writes`). It looks for the list or `No tasks yet` inside the `Tasks` region, so it fails when the board shows the load error. It does not pass without the feature. ✔

## Review limits

Bash `git diff` was refused partway through the review, so files were read at HEAD. The diff stat was read in full.

## Mutation check (report only)

Skipped: no mutation check for shape web-nextjs yet.
