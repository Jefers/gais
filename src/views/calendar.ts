import type { AppState, CalendarEvent, CalendarType } from "../types";
import { store } from "../store";
import { escapeHtml, escapeAttr, daysUntil } from "../utils";
import { openModal, confirmDialog } from "./modal";

interface CalState { month: Date; }
const view: CalState = { month: startOfMonth(new Date()) };

function startOfMonth(d: Date): Date { return new Date(d.getFullYear(), d.getMonth(), 1); }
function addMonths(d: Date, n: number): Date { return new Date(d.getFullYear(), d.getMonth() + n, 1); }

export function renderCalendar(root: HTMLElement, state: AppState): void {
  const monthStart = startOfMonth(view.month);
  const gridStart = new Date(monthStart);
  const dow = (monthStart.getDay() + 6) % 7;
  gridStart.setDate(gridStart.getDate() - dow);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const cells: Date[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    cells.push(d);
  }

  const eventsByDate = new Map<string, CalendarEvent[]>();
  for (const e of state.events) {
    const k = e.date;
    if (!eventsByDate.has(k)) eventsByDate.set(k, []);
    eventsByDate.get(k)!.push(e);
  }
  const extrasByDate = new Map<string, string[]>();
  for (const l of state.leads) {
    if (!l.follow_up_date) continue;
    const k = l.follow_up_date;
    if (!extrasByDate.has(k)) extrasByDate.set(k, []);
    extrasByDate.get(k)!.push(`Follow-up: ${l.business}`);
  }
  for (const t of state.tasks) {
    if (!extrasByDate.has(t.due)) continue;
    if (!extrasByDate.has(t.due)) extrasByDate.set(t.due, []);
    extrasByDate.get(t.due)!.push(`Task: ${t.title}`);
  }

  const monthLabel = monthStart.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  root.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:12px;">
      <button class="btn subtle tiny" data-act="prev">←</button>
      <h2 style="margin:0; font-size:var(--fs-lg);">${escapeHtml(monthLabel)}</h2>
      <button class="btn subtle tiny" data-act="next">→</button>
    </div>
    <div style="display:flex; gap:6px; margin-bottom:12px;">
      <button class="btn subtle tiny" data-act="today">Today</button>
      <button class="btn primary tiny" data-act="add-event" style="flex:1;">+ Event</button>
    </div>

    <div class="calendar-grid">
      ${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<div class="cal-day-header">${d.slice(0, 2)}</div>`).join("")}
      ${cells.map((d) => {
        const inMonth = d.getMonth() === monthStart.getMonth();
        const iso = d.toISOString().slice(0, 10);
        const isToday = d.getTime() === today.getTime();
        const events = eventsByDate.get(iso) ?? [];
        const extras = extrasByDate.get(iso) ?? [];
        return `
          <div class="cal-cell ${inMonth ? "" : "other-month"} ${isToday ? "today" : ""}" data-date="${iso}">
            <div class="cal-num">${d.getDate()}</div>
            ${events.slice(0, 2).map((e) => `<div class="cal-event ${escapeAttr(e.type)}" title="${escapeAttr(e.title)}">${escapeHtml(e.title)}</div>`).join("")}
            ${events.length > 2 ? `<div class="muted" style="font-size:9px;">+${events.length - 2}</div>` : ""}
            ${extras.slice(0, 1).map((x) => `<div class="cal-event" style="opacity:0.6; background:rgba(255,255,255,0.04); color:var(--text-muted); border-color:var(--panel-border);">${escapeHtml(x)}</div>`).join("")}
          </div>
        `;
      }).join("")}
    </div>

    <h3 style="margin:18px 0 10px; font-size:var(--fs-md); font-weight:600;">All events (${state.events.length})</h3>
    ${state.events.length === 0 ? `
      <div class="empty"><div class="empty-title">No events yet.</div><div class="empty-help">Tap a day or + Event to add one.</div></div>
    ` : `
      <div style="display:flex; flex-direction:column; gap:8px;">
        ${[...state.events].sort((a, b) => a.date.localeCompare(b.date)).map((e) => `
          <div data-event-id="${escapeAttr(e.id)}" style="display:flex; align-items:center; gap:10px; padding:12px; background:var(--panel); border:1px solid var(--panel-border); border-radius:var(--r-md);">
            <div style="width:42px; flex-shrink:0; text-align:center;">
              <div style="font-size:9px; color:var(--text-muted); text-transform:uppercase;">${escapeHtml(new Date(e.date).toLocaleDateString("en-GB", { month: "short" }))}</div>
              <div style="font-size:18px; font-weight:600; font-variant-numeric:tabular-nums;">${new Date(e.date).getDate()}</div>
            </div>
            <div style="flex:1; min-width:0;">
              <div style="font-weight:500; font-size:var(--fs-sm); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(e.title)}</div>
              <div class="muted" style="font-size:var(--fs-xs);">${daysUntilLabel(e.date)}</div>
            </div>
            <span class="badge ${badgeForType(e.type)}">${escapeHtml(e.type.replace("_", " "))}</span>
            <button class="btn subtle tiny" data-act="edit">Edit</button>
          </div>
        `).join("")}
      </div>
    `}
  `;

  root.querySelector<HTMLButtonElement>('[data-act="prev"]')?.addEventListener("click", () => { view.month = addMonths(view.month, -1); renderCalendar(root, store.getState()); });
  root.querySelector<HTMLButtonElement>('[data-act="next"]')?.addEventListener("click", () => { view.month = addMonths(view.month, 1); renderCalendar(root, store.getState()); });
  root.querySelector<HTMLButtonElement>('[data-act="today"]')?.addEventListener("click", () => { view.month = startOfMonth(new Date()); renderCalendar(root, store.getState()); });
  root.querySelector<HTMLButtonElement>('[data-act="add-event"]')?.addEventListener("click", () => openEventForm(state, null));

  root.querySelectorAll<HTMLElement>("[data-event-id]").forEach((el) => {
    const id = el.dataset.eventId!;
    const ev = state.events.find((e) => e.id === id);
    if (!ev) return;
    el.querySelector<HTMLButtonElement>('[data-act="edit"]')?.addEventListener("click", () => openEventForm(state, ev));
  });

  root.querySelectorAll<HTMLElement>(".cal-cell").forEach((cell) => {
    cell.addEventListener("dblclick", () => {
      const date = cell.dataset.date;
      if (!date) return;
      openEventForm(state, null, date);
    });
  });
}

function openEventForm(_state: AppState, event: CalendarEvent | null, defaultDate?: string): void {
  const isEdit = !!event;
  const e: CalendarEvent = event ?? {
    id: "",
    title: "",
    date: defaultDate ?? new Date().toISOString().slice(0, 10),
    type: "follow_up",
    linked_id: null,
    notes: "",
  };

  openModal({
    title: isEdit ? "Edit event" : "Add event",
    bodyHtml: `
      <div class="form-row"><label>Title *</label><input type="text" id="e-title" value="${escapeAttr(e.title)}" /></div>
      <div class="form-grid">
        <div class="form-row"><label>Date</label><input type="date" id="e-date" value="${escapeAttr(e.date)}" /></div>
        <div class="form-row"><label>Type</label>
          <select id="e-type">
            <option value="follow_up" ${e.type === "follow_up" ? "selected" : ""}>Follow-up</option>
            <option value="discovery" ${e.type === "discovery" ? "selected" : ""}>Discovery</option>
            <option value="decision" ${e.type === "decision" ? "selected" : ""}>Decision</option>
            <option value="deadline" ${e.type === "deadline" ? "selected" : ""}>Deadline</option>
            <option value="invoice" ${e.type === "invoice" ? "selected" : ""}>Invoice</option>
            <option value="internal" ${e.type === "internal" ? "selected" : ""}>Internal</option>
          </select>
        </div>
      </div>
      <div class="form-row"><label>Notes</label><textarea id="e-notes" rows="2">${escapeHtml(e.notes)}</textarea></div>
      ${isEdit ? '<button type="button" class="btn danger block" data-act="delete" style="margin-top:8px;">Delete event</button>' : ""}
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
        const title = (rootEl.querySelector("#e-title") as HTMLInputElement).value.trim();
        if (!title) {
          (rootEl.querySelector("#e-title") as HTMLInputElement).focus();
          return;
        }
        const payload = {
          title,
          date: (rootEl.querySelector("#e-date") as HTMLInputElement).value,
          type: (rootEl.querySelector("#e-type") as HTMLSelectElement).value as CalendarType,
          linked_id: e.linked_id,
          notes: (rootEl.querySelector("#e-notes") as HTMLTextAreaElement).value,
        };
        if (isEdit && event) store.updateEvent(event.id, payload);
        else store.addEvent(payload);
        (save?.closest(".modal-backdrop") as HTMLElement)?.remove();
      });
      del?.addEventListener("click", async () => {
        if (!event) return;
        const ok = await confirmDialog(`Delete event "${event.title}"?`);
        if (!ok) return;
        store.deleteEvent(event.id);
        (del.closest(".modal-backdrop") as HTMLElement)?.remove();
      });
    },
  });
}

function badgeForType(type: CalendarType): string {
  const map: Record<CalendarType, string> = {
    follow_up: "info", discovery: "accent", decision: "warn",
    deadline: "danger", invoice: "muted", internal: "muted",
  };
  return map[type] ?? "muted";
}

function daysUntilLabel(iso: string): string {
  const d = daysUntil(iso);
  if (d === null) return "";
  if (d < 0) return `${Math.abs(d)}d ago`;
  if (d === 0) return "today";
  return `in ${d}d`;
}
