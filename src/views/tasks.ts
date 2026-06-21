import type { AppState, Task, TaskStatus, TaskPriority } from "../types";
import { store } from "../store";
import { relativeDue, daysUntil, escapeHtml, escapeAttr } from "../utils";
import { openModal, confirmDialog } from "./modal";

type Filter = "all" | "overdue" | "today" | "this_week" | "done";
const view: { filter: Filter; owner: string; priority: string } = { filter: "all", owner: "all", priority: "all" };

export function renderTasks(root: HTMLElement, state: AppState): void {
  const filtered = state.tasks.filter((t) => {
    const d = daysUntil(t.due);
    if (view.filter === "overdue") {
      if (t.status === "done") return false;
      if (d === null || d >= 0) return false;
    } else if (view.filter === "today") {
      if (t.status === "done") return false;
      if (d !== 0) return false;
    } else if (view.filter === "this_week") {
      if (t.status === "done") return false;
      if (d === null || d < 0 || d > 7) return false;
    } else if (view.filter === "done") {
      if (t.status !== "done") return false;
    }
    if (view.owner !== "all" && t.owner !== view.owner) return false;
    if (view.priority !== "all" && t.priority !== view.priority) return false;
    return true;
  }).sort((a, b) => a.due.localeCompare(b.due));

  const counts = {
    overdue: state.tasks.filter((t) => t.status !== "done" && (daysUntil(t.due) ?? 0) < 0).length,
    today: state.tasks.filter((t) => t.status !== "done" && daysUntil(t.due) === 0).length,
    week: state.tasks.filter((t) => {
      const d = daysUntil(t.due);
      return t.status !== "done" && d !== null && d > 0 && d <= 7;
    }).length,
    done: state.tasks.filter((t) => t.status === "done").length,
  };

  root.innerHTML = `
    <div class="filter-chips">
      <button class="chip ${view.filter === "all" ? "active" : ""}" data-f="filter" data-v="all">All (${state.tasks.length})</button>
      <button class="chip ${view.filter === "overdue" ? "active" : ""}" data-f="filter" data-v="overdue">Late (${counts.overdue})</button>
      <button class="chip ${view.filter === "today" ? "active" : ""}" data-f="filter" data-v="today">Today (${counts.today})</button>
      <button class="chip ${view.filter === "this_week" ? "active" : ""}" data-f="filter" data-v="this_week">Week (${counts.week})</button>
      <button class="chip ${view.filter === "done" ? "active" : ""}" data-f="filter" data-v="done">Done (${counts.done})</button>
    </div>

    <div class="filter-chips" style="margin-bottom:12px;">
      <button class="chip ${view.priority === "all" ? "active" : ""}" data-f="priority" data-v="all">Any</button>
      <button class="chip ${view.priority === "urgent" ? "active" : ""}" data-f="priority" data-v="urgent">Urgent</button>
      <button class="chip ${view.priority === "high" ? "active" : ""}" data-f="priority" data-v="high">High</button>
      <button class="chip ${view.priority === "medium" ? "active" : ""}" data-f="priority" data-v="medium">Med</button>
      <button class="chip ${view.priority === "low" ? "active" : ""}" data-f="priority" data-v="low">Low</button>
    </div>

    <div id="task-list" style="display:flex; flex-direction:column; gap:8px;">
      ${filtered.length === 0 ? `<div class="empty"><div class="empty-title">Nothing here.</div><div class="empty-help">${state.tasks.length === 0 ? "Add a task." : "Try clearing filters."}</div></div>` : filtered.map((t) => renderTaskCard(t)).join("")}
    </div>

    <button class="btn primary block" data-act="add-task" style="position:sticky; bottom:calc(var(--tab-h) + var(--safe-bottom) + 12px); margin-top:12px; box-shadow: var(--shadow-1);">+ Task</button>
  `;

  root.querySelector<HTMLButtonElement>('[data-act="add-task"]')?.addEventListener("click", () => openTaskForm(state, null));

  root.querySelectorAll<HTMLButtonElement>("[data-f]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const f = btn.dataset.f as keyof typeof view;
      const v = btn.dataset.v ?? "";
      if (f === "filter") view.filter = v as Filter;
      else if (f === "owner") view.owner = v;
      else if (f === "priority") view.priority = v;
      renderTasks(root, store.getState());
    });
  });

  wireTaskHandlers(root, state);
}

function renderTaskCard(t: Task): string {
  const rel = relativeDue(t.due);
  const tone = rel.tone === "overdue" ? "danger" : rel.tone === "today" ? "accent" : rel.tone === "soon" ? "warn" : "muted";
  const prioTone = t.priority === "urgent" ? "danger" : t.priority === "high" ? "warn" : t.priority === "medium" ? "info" : "muted";

  return `
    <div data-task-id="${escapeAttr(t.id)}" style="display:flex; gap:10px; padding:12px; background:var(--panel); border:1px solid var(--panel-border); border-radius:var(--r-md); ${t.status === "done" ? "opacity:0.55;" : ""}">
      <button class="badge ${t.status === "done" ? "accent" : "muted"}" data-act="toggle-done" style="cursor:pointer; border:none; width:28px; height:28px; padding:0; flex-shrink:0; font-size:14px;" title="${t.status === "done" ? "Reopen" : "Done"}">
        ${t.status === "done" ? "✓" : "○"}
      </button>
      <div style="flex:1; min-width:0;">
        <div style="font-weight:500; font-size:var(--fs-sm); ${t.status === "done" ? "text-decoration:line-through; color:var(--text-muted);" : ""}">${escapeHtml(t.title)}</div>
        <div class="muted" style="font-size:var(--fs-xs); margin-top:2px; display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
          <span>${escapeHtml(t.owner)}</span>
          <span class="badge ${prioTone}" style="font-size:10px;">${escapeHtml(t.priority)}</span>
        </div>
      </div>
      <span class="badge ${tone}" style="flex-shrink:0; align-self:center;">${rel.label}</span>
      <button class="btn subtle tiny" data-act="edit" style="flex-shrink:0; align-self:center;">Edit</button>
    </div>
  `;
}

function wireTaskHandlers(root: HTMLElement, _state: AppState): void {
  root.querySelectorAll<HTMLElement>("[data-task-id]").forEach((el) => {
    const id = el.dataset.taskId!;
    const task = store.getState().tasks.find((t) => t.id === id);
    if (!task) return;
    el.querySelector<HTMLButtonElement>('[data-act="toggle-done"]')?.addEventListener("click", () => {
      store.updateTask(task.id, { status: task.status === "done" ? "todo" : "done" });
    });
    el.querySelector<HTMLButtonElement>('[data-act="edit"]')?.addEventListener("click", () => openTaskForm(store.getState(), task));
  });
}

function openTaskForm(state: AppState, task: Task | null): void {
  const isEdit = !!task;
  const t: Task = task ?? {
    id: "",
    title: "",
    owner: "You",
    status: "todo",
    priority: "medium",
    due: new Date().toISOString().slice(0, 10),
    linked_lead_id: null,
    linked_deal_id: null,
    notes: "",
  };

  openModal({
    title: isEdit ? "Edit task" : "Add task",
    bodyHtml: `
      <div class="form-row"><label>Title *</label><input type="text" id="t-title" value="${escapeAttr(t.title)}" /></div>
      <div class="form-grid">
        <div class="form-row"><label>Owner</label><input type="text" id="t-owner" value="${escapeAttr(t.owner)}" /></div>
        <div class="form-row"><label>Due</label><input type="date" id="t-due" value="${escapeAttr(t.due)}" /></div>
        <div class="form-row"><label>Status</label>
          <select id="t-status">
            <option value="todo" ${t.status === "todo" ? "selected" : ""}>To do</option>
            <option value="in_progress" ${t.status === "in_progress" ? "selected" : ""}>In progress</option>
            <option value="done" ${t.status === "done" ? "selected" : ""}>Done</option>
            <option value="blocked" ${t.status === "blocked" ? "selected" : ""}>Blocked</option>
          </select>
        </div>
        <div class="form-row"><label>Priority</label>
          <select id="t-priority">
            <option value="low" ${t.priority === "low" ? "selected" : ""}>Low</option>
            <option value="medium" ${t.priority === "medium" ? "selected" : ""}>Medium</option>
            <option value="high" ${t.priority === "high" ? "selected" : ""}>High</option>
            <option value="urgent" ${t.priority === "urgent" ? "selected" : ""}>Urgent</option>
          </select>
        </div>
        <div class="form-row"><label>Linked lead</label>
          <select id="t-lead">
            <option value="">— none —</option>
            ${state.leads.map((l) => `<option value="${escapeAttr(l.id)}" ${t.linked_lead_id === l.id ? "selected" : ""}>${escapeHtml(l.business)}</option>`).join("")}
          </select>
        </div>
        <div class="form-row"><label>Linked deal</label>
          <select id="t-deal">
            <option value="">— none —</option>
            ${state.deals.map((d) => `<option value="${escapeAttr(d.id)}" ${t.linked_deal_id === d.id ? "selected" : ""}>${escapeHtml(d.business)}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="form-row"><label>Notes</label><textarea id="t-notes" rows="2">${escapeHtml(t.notes)}</textarea></div>
      ${isEdit ? '<button type="button" class="btn danger block" data-act="delete" style="margin-top:8px;">Delete task</button>' : ""}
    `,
    footerHtml: `
      <button class="btn subtle" data-act="cancel">Cancel</button>
      <button class="btn primary" data-act="save">${isEdit ? "Save" : "Create"}</button>
    `,
    onMount: (rootEl) => {
      const footer = rootEl.parentElement?.querySelector(".modal-footer");
      const cancel = footer?.querySelector<HTMLButtonElement>('[data-act="cancel"]');
      const save = footer?.querySelector<HTMLButtonElement>('[data-act="save"]');
      const del = rootEl.querySelector<HTMLButtonElement>('[data-act="delete"]');
      cancel?.addEventListener("click", () => (cancel.closest(".modal-backdrop") as HTMLElement)?.remove());
      save?.addEventListener("click", () => {
        const title = (rootEl.querySelector("#t-title") as HTMLInputElement).value.trim();
        if (!title) {
          (rootEl.querySelector("#t-title") as HTMLInputElement).focus();
          return;
        }
        const payload = {
          title,
          owner: (rootEl.querySelector("#t-owner") as HTMLInputElement).value,
          status: (rootEl.querySelector("#t-status") as HTMLSelectElement).value as TaskStatus,
          priority: (rootEl.querySelector("#t-priority") as HTMLSelectElement).value as TaskPriority,
          due: (rootEl.querySelector("#t-due") as HTMLInputElement).value,
          linked_lead_id: ((rootEl.querySelector("#t-lead") as HTMLSelectElement).value || null),
          linked_deal_id: ((rootEl.querySelector("#t-deal") as HTMLSelectElement).value || null),
          notes: (rootEl.querySelector("#t-notes") as HTMLTextAreaElement).value,
        };
        if (isEdit && task) store.updateTask(task.id, payload);
        else store.addTask(payload);
        (save?.closest(".modal-backdrop") as HTMLElement)?.remove();
      });
      del?.addEventListener("click", async () => {
        if (!task) return;
        const ok = await confirmDialog(`Delete task "${task.title}"?`);
        if (!ok) return;
        store.deleteTask(task.id);
        (del.closest(".modal-backdrop") as HTMLElement)?.remove();
      });
    },
  });
}
