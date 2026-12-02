"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowRight, CalendarClock, Flame, Inbox, Plus, RotateCcw, Star, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useToast } from "@/components/Toasts";
import { api, type Project, type Task } from "@/lib/api";

const TABS = [
  { key: "inbox", label: "Inbox" },
  { key: "today", label: "Today" },
  { key: "scheduled", label: "Scheduled" },
  { key: "completed", label: "Done" },
  { key: "extinguished", label: "Extinguished" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const TIERS = ["spark", "ember", "flame", "inferno"] as const;
const ATTRS = ["vitality", "focus", "craft", "mind"] as const;

export default function TasksPage() {
  const [tab, setTab] = useState<Tab>("inbox");
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [title, setTitle] = useState("");
  const [tier, setTier] = useState<(typeof TIERS)[number]>("ember");
  const [attr, setAttr] = useState<(typeof ATTRS)[number]>("craft");
  const [projectId, setProjectId] = useState("");
  const [due, setDue] = useState("");
  const [isMit, setIsMit] = useState(false);
  const [newProject, setNewProject] = useState("");
  const toast = useToast();

  const load = useCallback(async () => {
    const [t, p] = await Promise.all([
      api<{ tasks: Task[] }>(`/api/tasks?status=${tab}`),
      api<{ projects: Project[] }>("/api/projects"),
    ]);
    setTasks(t.tasks);
    setProjects(p.projects);
  }, [tab]);

  useEffect(() => {
    setTasks(null);
    load().catch((e) => toast("error", e.message));
  }, [load, toast]);

  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      await load();
    } catch (err) {
      toast("error", (err as Error).message);
    }
  };

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const status = due ? "scheduled" : tab === "today" ? "today" : "inbox";
    await run(() =>
      api("/api/tasks", {
        body: {
          title,
          status,
          difficultyTier: tier,
          attributeTag: attr,
          isMit,
          projectId: projectId || undefined,
          dueAt: due ? new Date(`${due}T09:00:00`).toISOString() : undefined,
        },
      }),
    );
    setTitle("");
    setDue("");
    setIsMit(false);
  }

  async function addProject() {
    if (!newProject.trim()) return;
    await run(async () => {
      const res = await api<{ project: Project }>("/api/projects", { body: { name: newProject } });
      setProjectId(res.project.id);
    });
    setNewProject("");
  }

  const projectName = (id: string | null) => projects.find((p) => p.id === id);

  return (
    <AppShell title="Tasks">
      <form onSubmit={create} className="card flex flex-col gap-3 p-4">
        <div className="flex gap-2">
          <input className="input" placeholder="What needs doing?" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
          <button className="btn btn-primary" aria-label="Add task">
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <select className="input capitalize" value={tier} onChange={(e) => setTier(e.target.value as typeof tier)} aria-label="Difficulty">
            {TIERS.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select className="input capitalize" value={attr} onChange={(e) => setAttr(e.target.value as typeof attr)} aria-label="Attribute">
            {ATTRS.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
          <select className="input" value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Project">
            <option value="">No project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Schedule for" />
          <label className="flex items-center gap-2 text-xs text-zinc-400">
            <input type="checkbox" checked={isMit} onChange={(e) => setIsMit(e.target.checked)} /> MIT
          </label>
        </div>
        <div className="flex gap-2">
          <input className="input" placeholder="New project name" value={newProject} onChange={(e) => setNewProject(e.target.value)} maxLength={80} />
          <button type="button" className="btn btn-ghost shrink-0 text-xs" onClick={addProject}>
            Add project
          </button>
        </div>
        <p className="text-xs text-zinc-500">Pick a date to schedule it; it moves into Today on that day. Tasks untouched for 14 days burn out.</p>
      </form>

      <div className="grid grid-cols-3 gap-1 text-xs sm:flex sm:flex-wrap">
        {TABS.map((t) => (
          <button key={t.key} className={`tap-chip rounded-md px-2.5 py-1 text-center ${tab === t.key ? "bg-forge text-ember" : "text-zinc-500"}`} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      {tasks === null ? (
        <div className="skeleton h-32" />
      ) : tasks.length === 0 ? (
        <p className="card p-6 text-center text-sm text-zinc-400">Nothing here.</p>
      ) : (
        <ul className="stagger grid gap-2 lg:grid-cols-2">
          {tasks.map((t) => {
            const project = projectName(t.projectId);
            return (
              <li key={t.id} className="card lift flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className={`truncate text-sm font-medium ${t.status === "completed" ? "text-zinc-500 line-through" : ""}`}>
                    {t.isMit && <Star className="mr-1 inline h-3.5 w-3.5 fill-gold text-gold" />}
                    {t.title}
                  </p>
                  <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                    {t.difficultyTier} · {t.attributeTag}
                    {project && (
                      <span style={{ color: project.colorHex }}> · {project.name}</span>
                    )}
                    {t.dueAt && ` · ${new Date(t.dueAt).toLocaleDateString()}`}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  {(t.status === "inbox" || t.status === "scheduled") && (
                    <IconBtn label="Move to Today" onClick={() => run(() => api(`/api/tasks/${t.id}`, { method: "PATCH", body: { status: "today" } }))}>
                      <ArrowRight className="h-4 w-4" />
                    </IconBtn>
                  )}
                  {t.status === "today" && (
                    <IconBtn label="Back to Inbox" onClick={() => run(() => api(`/api/tasks/${t.id}`, { method: "PATCH", body: { status: "inbox" } }))}>
                      <Inbox className="h-4 w-4" />
                    </IconBtn>
                  )}
                  {t.status !== "completed" && t.status !== "extinguished" && (
                    <IconBtn label={t.isMit ? "Unmark MIT" : "Mark as MIT"} onClick={() => run(() => api(`/api/tasks/${t.id}`, { method: "PATCH", body: { isMit: !t.isMit } }))}>
                      <Star className={`h-4 w-4 ${t.isMit ? "fill-gold text-gold" : ""}`} />
                    </IconBtn>
                  )}
                  {t.status === "extinguished" && (
                    <IconBtn label="Rekindle" onClick={() => run(() => api(`/api/tasks/${t.id}/rekindle`, { method: "POST" }))}>
                      <Flame className="h-4 w-4 text-ember" />
                    </IconBtn>
                  )}
                  {t.status === "scheduled" && <CalendarClock className="m-1.5 h-4 w-4 text-zinc-600" />}
                  {t.status === "completed" && t.completedOn && (
                    <IconBtn label="Undo completion" onClick={() => run(() => api("/api/completions", { method: "DELETE", body: { entityType: "task", entityId: t.id } }))}>
                      <RotateCcw className="h-4 w-4" />
                    </IconBtn>
                  )}
                  <IconBtn
                    label="Delete"
                    onClick={() => {
                      if (window.confirm(`Delete "${t.title}"?`)) void run(() => api(`/api/tasks/${t.id}`, { method: "DELETE" }));
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </IconBtn>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </AppShell>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} title={label} aria-label={label} className="tap rounded-md p-1.5 text-zinc-400 hover:bg-obsidian hover:text-zinc-100">
      {children}
    </button>
  );
}
