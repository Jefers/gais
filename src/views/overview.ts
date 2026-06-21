import type { AppState, Lead, Task } from "../types";
import { gbp, formatDate, relativeDue, daysUntil } from "../utils";
import { store } from "../store";

export function renderOverview(root: HTMLElement, state: AppState): void {
  const leads = state.leads;
  const tasks = state.tasks;
  const deals = state.deals;
  const readiness = state.readiness;
  const events = state.events;

  const pipelineValue = deals.reduce((sum, d) => {
    if (["Pilot active", "Pilot complete", "Ongoing support"].includes(d.stage)) return sum + d.deal_value_gbp;
    if (d.stage === "Lost / not now") return sum;
    return sum + Math.round(d.deal_value_gbp * (d.probability / 100));
  }, 0);
  const pilotTarget = state.business.pilot_price_target_gbp;
  const readinessDone = readiness.filter((r) => r.done).length;
  const readinessTotal = readiness.length;
  const readinessPct = readinessTotal ? Math.round((readinessDone / readinessTotal) * 100) : 0;

  const upcomingFollowUps = leads
    .filter((l) => l.follow_up_date && !["Won - pilot scheduled", "Pilot active", "Pilot complete", "Ongoing support", "Lost / not now"].includes(l.stage))
    .map((l) => ({ lead: l, days: daysUntil(l.follow_up_date) ?? 999 }))
    .filter((x) => x.days <= 7)
    .sort((a, b) => a.days - b.days)
    .slice(0, 4);

  const overdueTasks = tasks.filter((t) => {
    if (t.status === "done") return false;
    const d = daysUntil(t.due);
    return d !== null && d < 0;
  });
  const overdueFollowUps = leads.filter((l) => {
    if (["Won - pilot scheduled", "Pilot active", "Pilot complete", "Ongoing support", "Lost / not now"].includes(l.stage)) return false;
    const d = daysUntil(l.follow_up_date);
    return d !== null && d < 0;
  });
  const totalOverdue = overdueTasks.length + overdueFollowUps.length;

  const todayTasks = tasks.filter((t) => t.status !== "done" && daysUntil(t.due) === 0);
  const weekTasks = tasks.filter((t) => {
    const d = daysUntil(t.due);
    return t.status !== "done" && d !== null && d > 0 && d <= 7;
  });

  const upcomingEvents = events
    .filter((e) => {
      const d = daysUntil(e.date);
      return d !== null && d >= -1 && d <= 14;
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4);

  const pilotGateItems = readiness.filter((r) => ["r-data-note", "r-phone-script", "r-email-template", "r-first-five-approved", "r-invoice-template", "r-payment-route", "r-no-unsupervised"].includes(r.id));
  const pilotGateDone = pilotGateItems.filter((r) => r.done).length;
  const pilotReady = pilotGateDone >= 5 && overdueFollowUps.length === 0;

  const guardrailAck = state.guardrails_acknowledged;

  root.innerHTML = `
    <div class="guardrail-banner" role="status">
      <span class="g-icon">⛔</span>
      <div style="flex:1; min-width:0;">
        <div class="g-title">No outreach without approval.</div>
        <div class="g-body">This dashboard tracks work, doesn't send it. "Approved" / "sent" reflect your manual sign-off.</div>
      </div>
      ${guardrailAck ? `<span class="badge accent">OK</span>` : `<button class="btn tiny" data-act="ack-guardrail">I understand</button>`}
    </div>

    <div class="kpi-grid">
      <div class="kpi accent">
        <div class="kpi-label">Pilot target</div>
        <div class="kpi-value">${gbp(pilotTarget)}</div>
        <div class="kpi-help">Floor ${gbp(state.business.pilot_discount_floor_gbp)} · ${gbp(state.business.ongoing_support_range_gbp_monthly[0])}–${gbp(state.business.ongoing_support_range_gbp_monthly[1])}/mo</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Pipeline</div>
        <div class="kpi-value">${gbp(pipelineValue)}</div>
        <div class="kpi-help">${deals.length} deal${deals.length === 1 ? "" : "s"} tracked</div>
      </div>
      <div class="kpi ${totalOverdue > 0 ? "danger" : "accent"}">
        <div class="kpi-label">Overdue</div>
        <div class="kpi-value">${totalOverdue}</div>
        <div class="kpi-help">${overdueTasks.length} task · ${overdueFollowUps.length} follow-up</div>
      </div>
      <div class="kpi ${pilotReady ? "accent" : "warn"}">
        <div class="kpi-label">Readiness</div>
        <div class="kpi-value">${pilotReady ? "Ready" : "Gaps"}</div>
        <div class="kpi-help">${pilotGateDone}/${pilotGateItems.length} gate · ${readinessPct}% overall</div>
      </div>
    </div>

    <section class="card">
      <div class="card-header">
        <div>
          <div class="sub">Next up</div>
          <h2>Follow-ups & tasks</h2>
        </div>
        <span class="badge muted">${upcomingFollowUps.length} follow-up · ${todayTasks.length + weekTasks.length} task</span>
      </div>

      ${upcomingFollowUps.length === 0 && todayTasks.length === 0 && weekTasks.length === 0 ? emptyState("All caught up.", "Nothing scheduled in the next 7 days.") : `
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${upcomingFollowUps.map(({ lead, days }) => renderFollowUpItem(lead, days)).join("")}
          ${[...overdueTasks, ...todayTasks, ...weekTasks].slice(0, 4 - upcomingFollowUps.length).map((t) => renderTaskItem(t)).join("")}
        </div>
      `}
    </section>

    ${upcomingEvents.length > 0 ? `
      <section class="card">
        <div class="card-header">
          <div>
            <div class="sub">Calendar</div>
            <h2>Upcoming</h2>
          </div>
        </div>
        <ul style="list-style:none; padding:0; margin:0; display:flex; flex-direction:column; gap:6px;">
          ${upcomingEvents.map((e) => `
            <li style="display:flex; align-items:center; gap:10px; padding:8px 0; border-bottom:1px solid var(--panel-border);">
              <div style="width:38px; flex-shrink:0; text-align:center;">
                <div style="font-size:9px; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.06em;">${escapeHtml(new Date(e.date).toLocaleDateString("en-GB", { month: "short" }))}</div>
                <div style="font-size:16px; font-weight:600; font-variant-numeric:tabular-nums;">${new Date(e.date).getDate()}</div>
              </div>
              <div style="flex:1; min-width:0;">
                <div style="font-weight:500; font-size:var(--fs-sm); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(e.title)}</div>
                <div class="muted" style="font-size:var(--fs-xs);">${formatDate(e.date)}</div>
              </div>
              <span class="badge muted">${escapeHtml(e.type.replace("_", " "))}</span>
            </li>
          `).join("")}
        </ul>
      </section>
    ` : ""}

    <section class="card">
      <div class="card-header">
        <div>
          <div class="sub">Trust gate</div>
          <h2>Readiness (${readinessPct}%)</h2>
        </div>
        <span class="badge ${pilotReady ? "accent" : "warn"}">${pilotReady ? "Ready" : `${pilotGateDone}/${pilotGateItems.length}`}</span>
      </div>
      <div class="progress-track" style="margin-bottom:14px;">
        <div class="progress-fill" style="width: ${readinessPct}%"></div>
      </div>
      <ul style="list-style:none; padding:0; margin:0;">
        ${readiness.slice(0, 5).map((r) => `
          <li class="checklist-item ${r.done ? "done" : ""}" data-toggle-r="${escapeAttr(r.id)}">
            <span class="checkbox">${r.done ? "✓" : ""}</span>
            <div class="item-body">
              <div class="item-label">${escapeHtml(r.label)}</div>
            </div>
          </li>
        `).join("")}
      </ul>
    </section>
  `;

  root.querySelector<HTMLButtonElement>('[data-act="ack-guardrail"]')?.addEventListener("click", () => {
    store.acknowledgeGuardrails();
  });

  root.querySelectorAll<HTMLElement>("[data-toggle-r]").forEach((el) => {
    el.addEventListener("click", () => {
      const id = el.dataset.toggleR;
      if (id) store.toggleReadiness(id);
    });
  });
}

function renderFollowUpItem(lead: Lead, days: number): string {
  const rel = days < 0
    ? `<span class="badge danger">${Math.abs(days)}d late</span>`
    : days === 0
      ? `<span class="badge accent">today</span>`
      : `<span class="badge muted">in ${days}d</span>`;
  return `
    <div style="display:flex; align-items:center; gap:10px; padding:10px 12px; background:var(--bg-elev); border:1px solid var(--panel-border); border-radius:var(--r-sm);">
      <div style="flex:1; min-width:0;">
        <div style="font-weight:500; font-size:var(--fs-sm);">${escapeHtml(lead.business)}</div>
        <div class="muted" style="font-size:var(--fs-xs); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(lead.next_action || lead.area || "—")}</div>
      </div>
      ${rel}
    </div>
  `;
}

function renderTaskItem(t: Task): string {
  const rel = relativeDue(t.due);
  const tone = rel.tone === "overdue" ? "danger" : rel.tone === "today" ? "accent" : rel.tone === "soon" ? "warn" : "muted";
  return `
    <div style="display:flex; align-items:center; gap:10px; padding:10px 12px; background:var(--bg-elev); border:1px solid var(--panel-border); border-radius:var(--r-sm);">
      <div style="flex:1; min-width:0;">
        <div style="font-weight:500; font-size:var(--fs-sm); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(t.title)}</div>
        <div class="muted" style="font-size:var(--fs-xs);">${escapeHtml(t.owner)} · ${escapeHtml(t.priority)} priority</div>
      </div>
      <span class="badge ${tone}">${rel.label}</span>
    </div>
  `;
}

function emptyState(title: string, help: string): string {
  return `<div class="empty"><div class="empty-title">${escapeHtml(title)}</div><div class="empty-help">${escapeHtml(help)}</div></div>`;
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function escapeAttr(value: string): string {
  return escapeHtml(value);
}
