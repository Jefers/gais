import type { AppState, Lead, Suitability, ApprovalStatus, InvoiceStatus } from "../types";
import { store } from "../store";
import { gbp, relativeDue } from "../utils";
import { openModal, confirmDialog } from "./modal";

type SuitabilityFilter = "all" | Suitability;
type ApprovalFilter = "all" | ApprovalStatus;
type SearchFilter = string;

const view: { suitability: SuitabilityFilter; approval: ApprovalFilter; search: SearchFilter } = { suitability: "all", approval: "all", search: "" };

export function renderLeads(root: HTMLElement, state: AppState): void {
  const filtered = state.leads.filter((l) => {
    if (view.suitability !== "all" && l.suitability !== view.suitability) return false;
    if (view.approval !== "all" && l.approval_status !== view.approval) return false;
    if (view.search.trim()) {
      const q = view.search.toLowerCase();
      const hay = [l.business, l.area, l.segment, l.email, l.phone, l.contact_name, l.notes, l.next_action].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const counts = {
    high: state.leads.filter((l) => l.suitability === "high").length,
    medium: state.leads.filter((l) => l.suitability === "medium").length,
    low: state.leads.filter((l) => l.suitability === "low").length,
  };

  root.innerHTML = `
    <div class="filter-chips">
      <button class="chip ${view.suitability === "all" ? "active" : ""}" data-f="suitability" data-v="all">All (${state.leads.length})</button>
      <button class="chip ${view.suitability === "high" ? "active" : ""}" data-f="suitability" data-v="high">High (${counts.high})</button>
      <button class="chip ${view.suitability === "medium" ? "active" : ""}" data-f="suitability" data-v="medium">Med (${counts.medium})</button>
      <button class="chip ${view.suitability === "low" ? "active" : ""}" data-f="suitability" data-v="low">Low (${counts.low})</button>
    </div>

    <div class="filter-chips" style="margin-bottom:12px;">
      <button class="chip ${view.approval === "all" ? "active" : ""}" data-f="approval" data-v="all">Any</button>
      <button class="chip ${view.approval === "draft" ? "active" : ""}" data-f="approval" data-v="draft">Draft</button>
      <button class="chip ${view.approval === "prepared" ? "active" : ""}" data-f="approval" data-v="prepared">Prepared</button>
      <button class="chip ${view.approval === "approved" ? "active" : ""}" data-f="approval" data-v="approved">Approved</button>
      <button class="chip ${view.approval === "sent" ? "active" : ""}" data-f="approval" data-v="sent">Sent</button>
    </div>

    <div class="form-row" style="margin-bottom:14px;">
      <input type="text" id="lead-search" placeholder="Search…" value="${escapeAttr(view.search)}" />
    </div>

    <div class="lead-list" id="lead-list">
      ${filtered.length === 0
        ? `<div class="empty"><div class="empty-title">No matching leads.</div><div class="empty-help">${state.leads.length === 0 ? "Tap + Add lead to start." : "Try clearing filters."}</div></div>`
        : filtered.map((l) => renderLeadCard(l)).join("")}
    </div>

    <button class="btn primary block" data-act="add-lead" style="position:sticky; bottom:calc(var(--tab-h) + var(--safe-bottom) + 12px); margin-top:12px; box-shadow: var(--shadow-1);">+ Add lead</button>
  `;

  root.querySelector<HTMLButtonElement>('[data-act="add-lead"]')?.addEventListener("click", () => openLeadForm(state, null));

  root.querySelectorAll<HTMLButtonElement>("[data-f]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const f = btn.dataset.f as "suitability" | "approval";
      const v = btn.dataset.v as SuitabilityFilter & ApprovalFilter;
      view[f] = v;
      renderLeads(root, store.getState());
    });
  });

  const search = root.querySelector<HTMLInputElement>("#lead-search");
  search?.addEventListener("input", () => {
    view.search = search.value;
    const list = root.querySelector<HTMLElement>("#lead-list");
    if (!list) return;
    const filteredNow = store.getState().leads.filter((l) => {
      if (view.suitability !== "all" && l.suitability !== view.suitability) return false;
      if (view.approval !== "all" && l.approval_status !== view.approval) return false;
      if (view.search.trim()) {
        const q = view.search.toLowerCase();
        const hay = [l.business, l.area, l.segment, l.email, l.phone, l.contact_name, l.notes, l.next_action].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    list.innerHTML = filteredNow.length === 0
      ? `<div class="empty"><div class="empty-title">No matching leads.</div><div class="empty-help">Try clearing filters.</div></div>`
      : filteredNow.map((l) => renderLeadCard(l)).join("");
    wireCardHandlers(root);
  });

  wireCardHandlers(root);
}

function renderLeadCard(l: Lead): string {
  const rel = relativeDue(l.follow_up_date);
  const tone = rel.tone === "overdue" ? "danger" : rel.tone === "today" ? "accent" : rel.tone === "soon" ? "warn" : "muted";
  const suitTone = l.suitability === "high" ? "accent" : l.suitability === "medium" ? "warn" : "muted";
  const approvalTone = l.approval_status === "approved" ? "accent" : l.approval_status === "sent" ? "info" : l.approval_status === "rejected" ? "danger" : "muted";

  return `
    <div class="lead-card" data-lead-id="${escapeAttr(l.id)}">
      <div class="lead-top">
        <div style="flex:1; min-width:0;">
          <div class="lead-name">${escapeHtml(l.business)}</div>
          <div class="lead-area">${escapeHtml(l.segment)} · ${escapeHtml(l.area)}</div>
        </div>
        <span class="badge ${suitTone}">${escapeHtml(l.suitability)}</span>
      </div>
      <div class="lead-meta">
        <span class="badge ${approvalTone}">${escapeHtml(l.approval_status)}</span>
        <span class="badge ${tone}">${escapeHtml(l.stage)}</span>
      </div>
      ${l.next_action ? `<div class="muted" style="font-size:var(--fs-xs); line-height:1.4;">${escapeHtml(l.next_action)}</div>` : ""}
      <div class="lead-foot">
        <div>
          <div class="lead-value">${gbp(l.deal_value_gbp)}</div>
          <div class="muted" style="font-size:var(--fs-xs);">${rel.label !== "—" ? rel.label + " · " : ""}${escapeHtml(l.follow_up_date || "—")}</div>
        </div>
        <div class="lead-actions">
          <button class="btn subtle tiny" data-act="edit">Edit</button>
          <button class="btn subtle tiny" data-act="approve">${l.approval_status === "approved" ? "Unapprove" : "Approve"}</button>
        </div>
      </div>
    </div>
  `;
}

function wireCardHandlers(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>(".lead-card[data-lead-id]").forEach((card) => {
    const id = card.dataset.leadId!;
    const lead = store.getState().leads.find((l) => l.id === id);
    if (!lead) return;
    card.querySelector<HTMLButtonElement>('[data-act="edit"]')?.addEventListener("click", () => openLeadForm(store.getState(), lead));
    card.querySelector<HTMLButtonElement>('[data-act="approve"]')?.addEventListener("click", () => {
      const next: ApprovalStatus = lead.approval_status === "approved" ? "prepared" : "approved";
      store.setLeadApproval(id, next);
    });
  });
}

function openLeadForm(_state: AppState, lead: Lead | null): void {
  const isEdit = !!lead;
  const today = new Date().toISOString().slice(0, 10);
  const inAWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const l: Lead = lead ?? {
    id: "",
    business: "",
    segment: "Estate agent",
    area: "",
    contact_name: "",
    phone: "",
    email: "",
    website: "",
    suitability: "medium",
    source: "Manual",
    notes: "",
    next_action: "",
    follow_up_date: inAWeek,
    stage: "Lead identified",
    deal_value_gbp: store.getState().business.pilot_price_target_gbp,
    invoice_status: "not_applicable",
    approval_status: "draft",
    created_at: today,
  };

  const stages = store.getState().pipeline_stages;
  const invoiceStatuses = store.getState().invoice_statuses;

  openModal({
    title: isEdit ? `Edit ${l.business}` : "Add lead",
    bodyHtml: `
      <div class="form-grid">
        <div class="form-row" style="grid-column:1/-1;">
          <label>Business name *</label>
          <input type="text" id="f-business" value="${escapeAttr(l.business)}" required />
        </div>
        <div class="form-row"><label>Segment</label><input type="text" id="f-segment" value="${escapeAttr(l.segment)}" /></div>
        <div class="form-row"><label>Area</label><input type="text" id="f-area" value="${escapeAttr(l.area)}" /></div>
        <div class="form-row"><label>Contact name</label><input type="text" id="f-contact" value="${escapeAttr(l.contact_name)}" /></div>
        <div class="form-row"><label>Suitability</label>
          <select id="f-suit">
            <option value="high" ${l.suitability === "high" ? "selected" : ""}>High</option>
            <option value="medium" ${l.suitability === "medium" ? "selected" : ""}>Medium</option>
            <option value="low" ${l.suitability === "low" ? "selected" : ""}>Low</option>
          </select>
        </div>
        <div class="form-row"><label>Phone</label><input type="text" id="f-phone" value="${escapeAttr(l.phone)}" inputmode="tel" /></div>
        <div class="form-row"><label>Email</label><input type="email" id="f-email" value="${escapeAttr(l.email)}" /></div>
        <div class="form-row" style="grid-column:1/-1;"><label>Website</label><input type="text" id="f-website" value="${escapeAttr(l.website)}" /></div>
        <div class="form-row"><label>Approval</label>
          <select id="f-approval">
            <option value="draft" ${l.approval_status === "draft" ? "selected" : ""}>Draft</option>
            <option value="prepared" ${l.approval_status === "prepared" ? "selected" : ""}>Prepared</option>
            <option value="approved" ${l.approval_status === "approved" ? "selected" : ""}>Approved</option>
            <option value="sent" ${l.approval_status === "sent" ? "selected" : ""}>Sent</option>
            <option value="rejected" ${l.approval_status === "rejected" ? "selected" : ""}>Rejected</option>
          </select>
        </div>
        <div class="form-row"><label>Stage</label>
          <select id="f-stage">
            ${stages.map((s) => `<option value="${escapeAttr(s)}" ${l.stage === s ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}
          </select>
        </div>
        <div class="form-row"><label>Value £</label><input type="number" min="0" step="25" id="f-value" value="${l.deal_value_gbp}" inputmode="numeric" /></div>
        <div class="form-row"><label>Follow-up</label><input type="date" id="f-followup" value="${escapeAttr(l.follow_up_date)}" /></div>
        <div class="form-row" style="grid-column:1/-1;"><label>Invoice</label>
          <select id="f-inv">
            ${invoiceStatuses.map((s) => `<option value="${s}" ${l.invoice_status === s ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="form-row"><label>Next action</label><input type="text" id="f-next" value="${escapeAttr(l.next_action)}" /></div>
      <div class="form-row"><label>Notes</label><textarea id="f-notes" rows="3">${escapeHtml(l.notes)}</textarea></div>
      ${isEdit ? '<button type="button" class="btn danger block" data-act="delete" style="margin-top:8px;">Delete lead</button>' : ""}
    `,
    footerHtml: `
      <button class="btn subtle" data-act="cancel">Cancel</button>
      <button class="btn primary" data-act="save">${isEdit ? "Save" : "Create"}</button>
    `,
    onMount: (rootEl) => {
      const footerActions = rootEl.parentElement?.querySelector(".modal-footer");
      const cancel = footerActions?.querySelector<HTMLButtonElement>('[data-act="cancel"]');
      const save = footerActions?.querySelector<HTMLButtonElement>('[data-act="save"]');
      const del = rootEl.querySelector<HTMLButtonElement>('[data-act="delete"]');
      cancel?.addEventListener("click", () => (cancel.closest(".modal-backdrop") as HTMLElement)?.remove());
      save?.addEventListener("click", () => {
        const business = (rootEl.querySelector("#f-business") as HTMLInputElement).value.trim();
        if (!business) {
          (rootEl.querySelector("#f-business") as HTMLInputElement).focus();
          return;
        }
        const payload = {
          business,
          segment: (rootEl.querySelector("#f-segment") as HTMLInputElement).value,
          area: (rootEl.querySelector("#f-area") as HTMLInputElement).value,
          source: (rootEl.querySelector("#f-source") as HTMLInputElement)?.value ?? l.source,
          contact_name: (rootEl.querySelector("#f-contact") as HTMLInputElement).value,
          phone: (rootEl.querySelector("#f-phone") as HTMLInputElement).value,
          email: (rootEl.querySelector("#f-email") as HTMLInputElement).value,
          website: (rootEl.querySelector("#f-website") as HTMLInputElement).value,
          suitability: (rootEl.querySelector("#f-suit") as HTMLSelectElement).value as Suitability,
          approval_status: (rootEl.querySelector("#f-approval") as HTMLSelectElement).value as ApprovalStatus,
          stage: (rootEl.querySelector("#f-stage") as HTMLSelectElement).value,
          deal_value_gbp: Number((rootEl.querySelector("#f-value") as HTMLInputElement).value) || 0,
          follow_up_date: (rootEl.querySelector("#f-followup") as HTMLInputElement).value,
          invoice_status: (rootEl.querySelector("#f-inv") as HTMLSelectElement).value as InvoiceStatus,
          next_action: (rootEl.querySelector("#f-next") as HTMLInputElement).value,
          notes: (rootEl.querySelector("#f-notes") as HTMLTextAreaElement).value,
        };
        if (isEdit && lead) store.updateLead(lead.id, payload);
        else store.addLead(payload);
        (save?.closest(".modal-backdrop") as HTMLElement)?.remove();
      });
      del?.addEventListener("click", async () => {
        if (!lead) return;
        const ok = await confirmDialog(`Delete "${lead.business}"?`);
        if (!ok) return;
        store.deleteLead(lead.id);
        (del.closest(".modal-backdrop") as HTMLElement)?.remove();
      });
    },
  });
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function escapeAttr(value: string): string { return escapeHtml(value); }
