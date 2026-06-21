import type { AppState, Pilot, InvoiceStatus } from "../types";
import { store } from "../store";
import { gbp, formatDate, daysUntil, escapeHtml, escapeAttr } from "../utils";
import { openModal, confirmDialog } from "./modal";

export function renderPilots(root: HTMLElement, state: AppState): void {
  root.innerHTML = `
    <button class="btn primary block" data-act="add-pilot" style="margin-bottom:14px;">+ Add pilot</button>

    ${state.pilots.length === 0 ? `
      <div class="empty">
        <div class="empty-title">No pilots yet.</div>
        <div class="empty-help">Created when a deal moves to "Won — pilot scheduled". You can draft one manually for planning.</div>
      </div>
    ` : `
      <div style="display:flex; flex-direction:column; gap:10px;">
        ${state.pilots.map((p) => renderPilotCard(p)).join("")}
      </div>
    `}
  `;

  root.querySelector<HTMLButtonElement>('[data-act="add-pilot"]')?.addEventListener("click", () => openPilotForm(state, null));

  root.querySelectorAll<HTMLElement>("[data-pilot-id]").forEach((el) => {
    const id = el.dataset.pilotId!;
    const pilot = state.pilots.find((p) => p.id === id);
    if (!pilot) return;
    el.querySelector<HTMLButtonElement>('[data-act="edit"]')?.addEventListener("click", () => openPilotForm(state, pilot));
    el.querySelector<HTMLButtonElement>('[data-act="toggle-guard"]')?.addEventListener("click", () => {
      store.updatePilot(pilot.id, { human_approval_guardrail: !pilot.human_approval_guardrail });
    });
    el.querySelectorAll<HTMLButtonElement>("[data-toggle-d]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.toggleD);
        const next = pilot.deliverables.map((d, i) => {
          const isDone = d.startsWith("✓ ");
          const text = isDone ? d.slice(2) : d;
          return i === idx ? (isDone ? text : "✓ " + text) : d;
        });
        store.updatePilot(pilot.id, { deliverables: next });
      });
    });
  });
}

function renderPilotCard(p: Pilot): string {
  const today = daysUntil(p.end_date);
  const endLabel = today === null ? "—" : today < 0 ? `${Math.abs(today)}d past end` : `${today}d left`;
  const endTone = today !== null && today < 0 ? "danger" : today !== null && today <= 3 ? "warn" : "muted";
  const invTone = p.invoice_status === "paid" ? "accent" : p.invoice_status === "overdue" ? "danger" : p.invoice_status === "sent" ? "info" : "muted";

  return `
    <div data-pilot-id="${escapeAttr(p.id)}" style="display:flex; flex-direction:column; gap:10px; padding:14px; background:var(--panel); border:1px solid var(--panel-border); border-radius:var(--r-md);">
      <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:10px;">
        <div style="flex:1; min-width:0;">
          <div style="font-weight:600; font-size:var(--fs-md);">${escapeHtml(p.business)}</div>
          <div class="muted" style="font-size:var(--fs-xs); margin-top:2px;">${escapeHtml(p.workflow || "—")}</div>
        </div>
        <div style="text-align:right; flex-shrink:0;">
          <div class="kpi-value tabular" style="font-size:var(--fs-xl);">${gbp(p.price_gbp)}</div>
          <div style="margin-top:2px;"><span class="badge ${invTone}">${escapeHtml(p.invoice_status)}</span></div>
        </div>
      </div>
      <div class="muted" style="font-size:var(--fs-xs); display:flex; gap:10px; flex-wrap:wrap;">
        <span>${formatDate(p.start_date)} → ${formatDate(p.end_date)}</span>
        <span class="badge ${endTone}">${endLabel}</span>
      </div>
      ${p.data_scope ? `<div class="muted" style="font-size:var(--fs-xs); line-height:1.4;">${escapeHtml(p.data_scope)}</div>` : ""}
      <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
        <button class="badge ${p.human_approval_guardrail ? "accent" : "danger"}" data-act="toggle-guard" style="cursor:pointer; border:none; font-size:11px;">
          ${p.human_approval_guardrail ? "✓ Human-approved" : "✗ Guardrail off"}
        </button>
        <span class="badge muted" style="font-size:11px;">${escapeHtml(p.improvement_report_status.replace("_", " "))}</span>
      </div>
      ${p.deliverables.length > 0 ? `
        <div style="display:flex; flex-wrap:wrap; gap:4px;">
          ${p.deliverables.map((d, i) => {
            const done = d.startsWith("✓ ");
            const text = done ? d.slice(2) : d;
            return `<button data-toggle-d="${i}" class="badge ${done ? "accent" : "muted"}" style="font-size:10px; padding:3px 8px; cursor:pointer; border:none;">${done ? "✓" : "○"} ${escapeHtml(text)}</button>`;
          }).join("")}
        </div>
      ` : ""}
      <div style="display:flex; gap:6px;">
        <button class="btn subtle tiny" data-act="edit" style="margin-left:auto;">Edit</button>
      </div>
    </div>
  `;
}

function openPilotForm(state: AppState, pilot: Pilot | null): void {
  const isEdit = !!pilot;
  const p: Pilot = pilot ?? {
    id: "",
    deal_id: null,
    business: "",
    workflow: "Open-loop tracker + weekly summary",
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    price_gbp: state.business.pilot_price_target_gbp,
    invoice_status: "not_sent",
    data_scope: "No customer data ingested without explicit scope",
    human_approval_guardrail: true,
    deliverables: ["Open-loop tracker set up", "Business context notes", "Draft follow-ups workflow", "Weekly summary", "1–3 mini SOPs", "Improvement report"],
    improvement_report_status: "not_started",
    notes: "",
  };

  openModal({
    title: isEdit ? "Edit pilot" : "Add pilot",
    bodyHtml: renderPilotFormHtml(p, state) + (isEdit ? '<button type="button" class="btn danger block" data-act="delete" style="margin-top:8px;">Delete pilot</button>' : ""),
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
        const business = (rootEl.querySelector("#p-business") as HTMLInputElement).value.trim();
        if (!business) { (rootEl.querySelector("#p-business") as HTMLInputElement).focus(); return; }
        const deliverables = ((rootEl.querySelector("#p-deliv") as HTMLTextAreaElement).value).split("\n").map((s) => s.trim()).filter(Boolean);
        const payload = {
          deal_id: p.deal_id,
          business,
          workflow: (rootEl.querySelector("#p-workflow") as HTMLInputElement).value,
          start_date: (rootEl.querySelector("#p-start") as HTMLInputElement).value,
          end_date: (rootEl.querySelector("#p-end") as HTMLInputElement).value,
          price_gbp: Number((rootEl.querySelector("#p-price") as HTMLInputElement).value) || 0,
          invoice_status: (rootEl.querySelector("#p-inv") as HTMLSelectElement).value as InvoiceStatus,
          data_scope: (rootEl.querySelector("#p-scope") as HTMLTextAreaElement).value,
          human_approval_guardrail: (rootEl.querySelector("#p-guard") as HTMLInputElement).checked,
          deliverables,
          improvement_report_status: (rootEl.querySelector("#p-imp") as HTMLSelectElement).value as Pilot["improvement_report_status"],
          notes: (rootEl.querySelector("#p-notes") as HTMLTextAreaElement).value,
        };
        if (isEdit && pilot) store.updatePilot(pilot.id, payload);
        else store.addPilot(payload);
        (save?.closest(".modal-backdrop") as HTMLElement)?.remove();
      });
      del?.addEventListener("click", async () => {
        if (!pilot) return;
        const ok = await confirmDialog(`Delete pilot for "${pilot.business}"?`);
        if (!ok) return;
        store.deletePilot(pilot.id);
        (del.closest(".modal-backdrop") as HTMLElement)?.remove();
      });
    },
  });
}

function renderPilotFormHtml(p: Pilot, state: AppState): string {
  return `
    <div class="form-grid">
      <div class="form-row" style="grid-column:1/-1;"><label>Business *</label><input type="text" id="p-business" value="${escapeAttr(p.business)}" /></div>
      <div class="form-row" style="grid-column:1/-1;"><label>Workflow</label><input type="text" id="p-workflow" value="${escapeAttr(p.workflow)}" /></div>
      <div class="form-row"><label>Start</label><input type="date" id="p-start" value="${escapeAttr(p.start_date)}" /></div>
      <div class="form-row"><label>End</label><input type="date" id="p-end" value="${escapeAttr(p.end_date)}" /></div>
      <div class="form-row"><label>Price £</label><input type="number" id="p-price" min="0" step="25" value="${p.price_gbp}" inputmode="numeric" /></div>
      <div class="form-row"><label>Invoice</label>
        <select id="p-inv">
          ${state.invoice_statuses.map((s) => `<option value="${s}" ${p.invoice_status === s ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}
        </select>
      </div>
      <div class="form-row" style="grid-column:1/-1;"><label>Improvement report</label>
        <select id="p-imp">
          <option value="not_started" ${p.improvement_report_status === "not_started" ? "selected" : ""}>Not started</option>
          <option value="in_progress" ${p.improvement_report_status === "in_progress" ? "selected" : ""}>In progress</option>
          <option value="drafted" ${p.improvement_report_status === "drafted" ? "selected" : ""}>Drafted</option>
          <option value="delivered" ${p.improvement_report_status === "delivered" ? "selected" : ""}>Delivered</option>
        </select>
      </div>
    </div>
    <div class="form-row"><label>Data scope</label><textarea id="p-scope" rows="2">${escapeHtml(p.data_scope)}</textarea></div>
    <div class="form-row">
      <label class="flex items-center gap-2" style="text-transform:none; letter-spacing:normal;">
        <input type="checkbox" id="p-guard" ${p.human_approval_guardrail ? "checked" : ""} style="width:auto;" />
        <span>Human-approval guardrail (recommended)</span>
      </label>
    </div>
    <div class="form-row"><label>Deliverables (one per line, "✓ " prefix = done)</label><textarea id="p-deliv" rows="5">${escapeHtml(p.deliverables.join("\n"))}</textarea></div>
    <div class="form-row"><label>Notes</label><textarea id="p-notes" rows="2">${escapeHtml(p.notes)}</textarea></div>
  `;
}
