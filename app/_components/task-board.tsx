"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import {
  LIMIT_REACHED,
  LOAD_FAILED,
  NO_DUE_DATE,
  NO_TASKS,
  SAVE_FAILED,
} from "@/lib/tasks/messages";
import type { CreateResult, CreateTask, FieldErrors, Task } from "@/lib/tasks/types";
import { validateNewTask } from "@/lib/tasks/validate";

export type TaskBoardProps = { initialTasks: Task[] | null; createTask: CreateTask };

type FocusTarget = "title" | "due_date" | "button";

function WarningIcon() {
  return (
    <svg
      className="field-message-icon"
      aria-hidden="true"
      focusable="false"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
      <path d="M12 9v4M12 17h.01" />
    </svg>
  );
}

export function TaskBoard({ initialTasks, createTask }: TaskBoardProps) {
  const [tasks, setTasks] = useState<Task[]>(initialTasks ?? []);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formMessage, setFormMessage] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const [focus, setFocus] = useState<{ target: FocusTarget; n: number } | null>(null);

  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!focus) return;
    const el =
      focus.target === "title"
        ? titleRef.current
        : focus.target === "due_date"
          ? dateRef.current
          : buttonRef.current;
    el?.focus();
  }, [focus]);

  function requestFocus(target: FocusTarget) {
    setFocus((f) => ({ target, n: (f?.n ?? 0) + 1 }));
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFieldErrors({});
    setFormMessage(null);
    setStatus("");

    const errors = validateNewTask({ title });
    if (errors.title) {
      setFieldErrors({ title: errors.title });
      requestFocus("title");
      return;
    }

    setPending(true);
    let r: CreateResult;
    try {
      r = await createTask({ title, due_date: dueDate || null });
    } catch {
      r = { kind: "failed" };
    }
    setPending(false);

    if (r.kind === "created") {
      setTasks((prev) => [...prev, r.task]);
      setTitle("");
      setDueDate("");
      setStatus(`Task added: ${title}`);
      requestFocus("title");
    } else if (r.kind === "invalid") {
      setFieldErrors(r.fields);
      requestFocus(r.fields.title ? "title" : "due_date");
    } else if (r.kind === "limit") {
      setFormMessage(LIMIT_REACHED);
      requestFocus("button");
    } else {
      setFormMessage(SAVE_FAILED);
      requestFocus("button");
    }
  }

  const loadFailed = initialTasks === null;

  return (
    <>
      <section className="section" aria-labelledby="new-task-heading">
        <div className="section-head">
          <h2 id="new-task-heading" className="section-title">
            New task
          </h2>
        </div>
        <form className="task-form" noValidate onSubmit={onSubmit}>
          <div className="field">
            <label htmlFor="task-title">Title</label>
            <input
              ref={titleRef}
              id="task-title"
              name="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-invalid={fieldErrors.title ? "true" : undefined}
              aria-describedby={fieldErrors.title ? "task-title-error" : undefined}
            />
            {fieldErrors.title ? (
              <p id="task-title-error" className="field-message">
                <WarningIcon />
                {fieldErrors.title}
              </p>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="task-due-date">Due date (optional)</label>
            <input
              ref={dateRef}
              id="task-due-date"
              name="due_date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              aria-invalid={fieldErrors.due_date ? "true" : undefined}
              aria-describedby={fieldErrors.due_date ? "task-due-date-error" : undefined}
            />
            {fieldErrors.due_date ? (
              <p id="task-due-date-error" className="field-message">
                <WarningIcon />
                {fieldErrors.due_date}
              </p>
            ) : null}
          </div>
          {formMessage ? (
            <p role="alert" className="field-message">
              <WarningIcon />
              {formMessage}
            </p>
          ) : null}
          <button
            ref={buttonRef}
            type="submit"
            className="btn btn-primary"
            disabled={pending}
          >
            {pending ? "Adding…" : "Add task"}
          </button>
        </form>
        <p role="status" className="visually-hidden">
          {status}
        </p>
      </section>

      <section className="section" aria-labelledby="tasks-heading">
        <div className="section-head">
          <h2 id="tasks-heading" className="section-title">
            Tasks
          </h2>
        </div>
        {loadFailed ? (
          <p role="alert" className="field-message">
            <WarningIcon />
            {LOAD_FAILED}
          </p>
        ) : null}
        {tasks.length > 0 ? (
          <ol className="task-list">
            {tasks.map((task) => (
              <li key={task.id} className="task-item">
                <span className="task-title">{task.title}</span>
                {task.due_date ? (
                  <time className="task-date" dateTime={task.due_date}>
                    {task.due_date}
                  </time>
                ) : (
                  <span className="task-date">{NO_DUE_DATE}</span>
                )}
              </li>
            ))}
          </ol>
        ) : loadFailed ? null : (
          <p>{NO_TASKS}</p>
        )}
      </section>
    </>
  );
}
