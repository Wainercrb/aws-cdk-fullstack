"use client";

import { useEffect, useState, type FormEvent } from "react";

type Task = { id: string; title: string; completed: boolean; createdAt: string; updatedAt: string };
type Filter = "All" | "Active" | "Completed";

async function request(path: string, options?: RequestInit) {
  const response = await fetch(`${process.env.NEXT_PUBLIC_API_ORIGIN || "http://backend.localhost"}${path}`, { ...options, headers: { "Content-Type": "application/json" }, cache: "no-store" });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || "Could not complete the operation.");
  }
  return response.status === 204 ? null : response.json();
}

export default function TaskBoard() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState("");
  const [filter, setFilter] = useState<Filter>("All");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  async function load() {
    setLoading(true); setError("");
    try { setTasks(await request("/api/tasks")); }
    catch (e) { setError(e instanceof Error ? e.message : "Connection error."); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    const controller = new AbortController();
    void request("/api/tasks", { signal: controller.signal })
      .then(items => { if (!controller.signal.aborted) setTasks(items); })
      .catch(error => {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Connection error.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  async function mutate(action: () => Promise<void>) {
    setBusy(true); setError("");
    try { await action(); }
    catch (e) { setError(e instanceof Error ? e.message : "Connection error."); }
    finally { setBusy(false); }
  }

  function create(event: FormEvent) {
    event.preventDefault();
    void mutate(async () => {
      const task = await request("/api/tasks", { method: "POST", body: JSON.stringify({ title }) });
      setTasks(current => [task, ...current]); setTitle("");
    });
  }

  function update(task: Task, data: { title?: string; completed?: boolean }) {
    void mutate(async () => {
      const updated = await request(`/api/tasks/${task.id}`, { method: "PATCH", body: JSON.stringify(data) });
      setTasks(current => current.map(item => item.id === task.id ? updated : item)); setEditing(null);
    });
  }

  const done = tasks.filter(task => task.completed).length;
  const visible = tasks.filter(task => filter === "All" || task.completed === (filter === "Completed"));

  return (
    <section className="workspace" aria-label="Task list">
      <div className="section-heading"><div><p className="eyebrow">YOUR DAY, YOUR PACE</p><h2>My tasks <span>{tasks.length}</span></h2></div><span className="progress-label">{done} of {tasks.length} completed</span></div>
      <div className="progress" role="progressbar" aria-label="Completed tasks" aria-valuemin={0} aria-valuemax={tasks.length || 1} aria-valuenow={done}><span style={{ width: `${tasks.length ? done / tasks.length * 100 : 0}%` }} /></div>
      <form className="add-form" onSubmit={create}><span aria-hidden="true">＋</span><input aria-label="New task" value={title} onChange={e => setTitle(e.target.value)} maxLength={200} required placeholder="What would you like to do today?" disabled={busy || loading} /><button disabled={busy || loading || !title.trim()} type="submit">Add <span aria-hidden="true">↗</span></button></form>
      <div className="filters" aria-label="Filter tasks">{(["All", "Active", "Completed"] as Filter[]).map(value => <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value}</button>)}</div>
      {error && <div className="error" role="alert">{error} <button onClick={() => void load()} disabled={busy || loading}>Retry</button></div>}
      {loading ? <p className="empty" role="status">Loading your tasks…</p> : visible.length === 0 ? <div className="empty"><span className="empty-icon" aria-hidden="true">✓</span><h3>{tasks.length ? "All clear here" : "A fresh start"}</h3><p>{tasks.length ? "No tasks match this filter." : "Add your first task and start with something small."}</p></div> : <ul className="tasks">{visible.map(task => <li key={task.id} className={task.completed ? "completed" : ""}>
        <input type="checkbox" aria-label={`Complete: ${task.title}`} checked={task.completed} disabled={busy} onChange={() => update(task, { completed: !task.completed })} />
        {editing === task.id ? <form className="edit-form" onSubmit={e => { e.preventDefault(); update(task, { title: draft }); }}><input autoFocus aria-label="Edit title" value={draft} onChange={e => setDraft(e.target.value)} maxLength={200} required disabled={busy} /><button disabled={busy || !draft.trim()}>Save</button><button type="button" disabled={busy} onClick={() => setEditing(null)}>Cancel</button></form> : <><span className="task-title">{task.title}</span><div className="actions"><button disabled={busy} onClick={() => { setEditing(task.id); setDraft(task.title); }} aria-label={`Edit: ${task.title}`}>Edit</button><button className="delete" disabled={busy} aria-label={`Delete: ${task.title}`} onClick={() => void mutate(async () => { await request(`/api/tasks/${task.id}`, { method: "DELETE" }); setTasks(current => current.filter(item => item.id !== task.id)); })}>Delete</button></div></>}
      </li>)}</ul>}
      <div className="workspace-footer"><span>{tasks.length - done} remaining</span><span>Progress starts with one small step.</span></div>
    </section>
  );
}
