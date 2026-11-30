---
spec_id: 001-task-board-start-page-that-lists-and
spec_hash: e7043c97f92c
---

# UX — 001 Task board start page that lists and creates tasks

## Flows

The spec lists no stories; the flows follow its criteria for one person using the board.

### Flow 1: see the tasks

1. The person opens the start page `/`. The server loads `GET {API_URL}/tasks` before the page is sent (AC-001.1, AC-001.6).
2. If the API answers `200` with tasks, the page shows the "New task" form and below it the "Tasks" list, in the API's order, each with its title and its due date as `YYYY-MM-DD` or `No due date` (AC-001.1).
3. If the API answers `200` with `[]`, the page shows the form and, in place of the list, `No tasks yet` (AC-001.2).
4. If the load fails (no connection, more than 5 seconds, any status but `200`), the page shows the form and, in place of the list, `Tasks could not be loaded. Please try again later.` (AC-001.6).

### Flow 2: create a task

1. The person types a title in "Title", optionally picks a date in "Due date (optional)", and presses "Add task" or Enter (AC-001.3).
2. The board trims the title for checking only. If it is empty, the title field shows `Title is required`; if it is longer than 200 characters, it shows `Title can have at most 200 characters`. No request is sent, both values stay, focus goes to the title field (AC-001.4).
3. Otherwise the button shows `Adding…` and is disabled while the board sends `POST {API_URL}/tasks` with the title as typed and the date or `null` (AC-001.3).
4. On `201` the returned task appears as the last item of the list (replacing `No tasks yet` when it was the first), both fields are emptied, the page does not navigate, and focus returns to the title field (AC-001.3).
5. On `422` each `detail` item's `msg` appears under the field its `loc` ends with (`title` or `due_date`), the values stay, the list is unchanged, focus goes to the first field with a message (AC-001.5).
6. On `507` the form shows `The task limit of 1000 is reached.`, the values stay, the list is unchanged (AC-001.8).
7. On `503`, any unlisted status, an unreadable body, no connection or no answer within 5 seconds, the form shows `The task could not be saved. Please try again later.` and the values stay (AC-001.7).
8. The next submit clears all earlier messages before it is checked again (AC-001.4, AC-001.5, AC-001.7, AC-001.8).

## Screens

### Task board — route `/`

Purpose: list every task and create new ones without leaving the page. It replaces the template's start page (hero, "What's included", "Get started"), whose content no criterion needs. Criteria: AC-001.1, AC-001.2, AC-001.3, AC-001.4, AC-001.5, AC-001.6, AC-001.7, AC-001.8.

```
+------------------------------------------------------+
| [T] taskboard30-web            Health  Ready  Metrics |  SiteHeader (unchanged)
+------------------------------------------------------+
| Task board                                       (h1) |
|                                                      |
| New task                                         (h2) |
|  Title                                               |
|  [______________________________________]            |
|  ! Title is required             (field message)     |
|  Due date (optional)                                 |
|  [ yyyy-mm-dd  v]                                    |
|  ! <due_date msg from 422>       (field message)     |
|  ! The task could not be saved. ... (form message)   |
|  [ Add task ]                                        |
|                                                      |
| Tasks                                            (h2) |
|  1. Buy milk                          2026-12-24     |
|  2. Call the plumber                  No due date    |
|     -- or: No tasks yet                              |
|     -- or: Tasks could not be loaded. Please try ... |
+------------------------------------------------------+
| SiteFooter (unchanged)                               |
+------------------------------------------------------+
```

The form sits above the list so it stays in reach when the list is long (up to 1000 tasks); a new task is appended at the end of the list.

Elements in order:

1. `<main id="main-content">` (the layout's skip link targets it).
2. Heading `Task board` (h1).
3. Section "New task" (h2 `New task`), a form with `noValidate` so the board's own messages show, not the browser's:
   - Label `Title`, a text input `name="title"`, no `maxLength` attribute (a person must be able to enter 201 characters to get the message of AC-001.4).
   - The title field message, shown only when there is one.
   - Label `Due date (optional)`, an `<input type="date" name="due_date">`.
   - The date field message, shown only when a `422` names `due_date`.
   - The form message (save failure or task limit), shown only when there is one, directly above the button.
   - Button `Add task` (primary), type submit.
4. Section "Tasks" (h2 `Tasks`) with exactly one of:
   - An ordered list `<ol>` of tasks in the API's order; each item shows the title (wrapping long words, never truncated) and on the same row, right-aligned on wide screens and below the title on narrow ones, the due date as `<time dateTime="YYYY-MM-DD">YYYY-MM-DD</time>` or the text `No due date`.
   - The paragraph `No tasks yet`.
   - The load error paragraph `Tasks could not be loaded. Please try again later.`

Reuses: `RootLayout` (skip link, `.container .content`), `SiteHeader`, `SiteFooter`, the `.section`, `.section-head`, `.section-title` classes for the two sections, `.btn .btn-primary` for the button, the design tokens of `app/globals.css`. New: a server component that loads the tasks, a client component holding the form and the list it appends to, and field, message and list styles in `globals.css`. The template's `FeatureCard`, icons and `.hero` are no longer used on this page.

## States

### Task board `/`

| State | What the person sees |
|---|---|
| Loading (page) | Nothing extra: the list is loaded on the server, so the page arrives complete (at most 5 seconds for the API). No spinner or skeleton. |
| Empty | Form, and under "Tasks": `No tasks yet` (AC-001.2). |
| Loaded | Form, and under "Tasks": the numbered list, each row the title and `YYYY-MM-DD` or `No due date` (AC-001.1). |
| Load error | Form, and under "Tasks", in place of the list: `Tasks could not be loaded. Please try again later.` (AC-001.6). The form stays usable. |
| Submitting | Button text `Adding…`, button disabled, fields keep their values (AC-001.3). |
| Success | The new task is the last list item; both fields are empty; a visually hidden status announces `Task added: <title>` to screen readers (AC-001.3). From the empty state, `No tasks yet` is replaced by a list holding the new task. From the load error state, the load message stays and a list holding only the tasks added since appears below it. |
| Title invalid (before sending) | Under Title: `Title is required` or `Title can have at most 200 characters`; values kept; no request (AC-001.4). |
| Rejected by API (`422`) | Under Title and/or Due date: each item's `msg` as sent by the API (e.g. `Title is required`, `Due date must be a date in the form YYYY-MM-DD`); values kept; list unchanged (AC-001.5). |
| Task limit (`507`) | Form message: `The task limit of 1000 is reached.`; values kept; list unchanged (AC-001.8). |
| Save error | Form message: `The task could not be saved. Please try again later.`; values kept; list unchanged (AC-001.7). |

## Accessibility

- **Headings:** one h1 `Task board`; h2 `New task` and h2 `Tasks`. Each section is labelled by its h2 (`aria-labelledby`).
- **Keyboard order:** skip link, brand, header links (Health, Ready, Metrics), Title, Due date, Add task, then the footer. The list has no focusable items. Enter in either field submits the form.
- **Labels:** every input has a visible `<label for>`: `Title`, `Due date (optional)`. The button's name is its text, `Add task` (`Adding…` while submitting). The list takes the accessible name `Tasks` from its section heading.
- **Field messages:** each has an id; while it is shown the field has `aria-invalid="true"` and `aria-describedby` pointing to it; both are removed on the next submit that passes.
- **Form message and load error:** rendered in a `role="alert"` element, so a screen reader announces it when it appears (AC-001.6, AC-001.7, AC-001.8). The success status uses `role="status"` (polite).
- **Focus after each action:**
  - Invalid title (AC-001.4): focus moves to the title field, which reads its message.
  - `422` (AC-001.5): focus moves to the first field that shows a message (Title before Due date).
  - Success (AC-001.3): focus moves to the emptied title field, ready for the next task.
  - Save error or task limit (AC-001.7, AC-001.8): focus returns to the re-enabled `Add task` button so a retry is one key press; the alert is announced.
- **Colour-independent messages:** every message is text that says what is wrong, preceded by a warning icon marked `aria-hidden="true"`; the error colour is added on top, never alone. An invalid field also gets a thicker border, not only a coloured one.
- **Dates:** shown as the API's `YYYY-MM-DD` text inside `<time dateTime>`; `No due date` is text, never an empty cell.
- **Contrast and motion:** use the existing tokens (light and dark themes) and focus styles; no animation when a task is added.
