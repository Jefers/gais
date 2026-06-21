import type { AppState, Invoice, InvoiceStatus } from "../types";
import { store } from "../store";
import { gbp, formatDate, daysUntil, escapeHtml, escapeAttr } from "../utils";
import { openModal, confirmDialog } from "./modal";

export function renderInvoices(root: HTMLElement, state: AppState): void {
  const totalInvoiced = state.invoices.reduce((s, i) => s + i.amount_gbp, 0);
  const totalPaid = state.invoices.filter((i) => i.status === "paid").reduce((s, i) => s + i.amount_gbp, 0);
  const totalOutstanding = state.invoices.filter((i) => ["sent", "part_paid", "overdue"].includes(i.status)).reduce((s, i) => s + i.amount_gbp, 0);
  const overdueCount = state.invoices.filter((i) => i.status === "overdue" || (i.due_date && daysUntil(i.due_date) !== null && daysUntil(i.due_date)! < 0 && (i.status === "sent" || i.status === "part_paid"))).length;

  root.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi"><div class="kpi-label">Invoiced</div><div class="kpi-value">${gbp(totalInvoiced)}</div></div>
      <div class="kpi accent"><div class="kpi-label">Paid</div><div class="kpi-value">${gbp(totalPaid)}</div></div>
      <div class="kpi ${totalOutstanding > 0 ? "warn" : ""}"><div class="kpi-label">Outstanding</div><div class="kpi-value">${gbp(totalOutstanding)}</div></div>
      <div class="kpi ${overdueCount > 0 ? "danger" : ""}"><div class="kpi-label">Overdue</div><div class="kpi-value">${overdueCount}</div></div>
    </div>

    <button class="btn primary block" data-act="add-invoice" style="margin-bottom:14px;">+ New invoice</button>

    ${state.invoices.length === 0 ? `
      <div class="empty"><div class="empty-title">No invoices yet.</div><div class="empty-help">Create one when a deal moves to Pilot or Ongoing.</div></div>
    ` : `
      <div style="display:flex; flex-direction:column; gap:8px;">
        ${[...state.invoices].sort((a, b) => b.due_date.localeCompare(a.due_date)).map((i) => renderInvoiceCard(i)).join("")}
      </div>
    `}
  `;

  root.querySelector<HTMLButtonElement>('[data-act="add-invoice"]')?.addEventListener("click", () => openInvoiceForm(state, null));

  root.querySelectorAll<HTMLElement>("[data-invoice-id]").forEach((el) => {
    const id = el.dataset.invoiceId!;
    const inv = state.invoices.find((i) => i.id === id);
    if (!inv) return;
    el.querySelector<HTMLButtonElement>('[data-act="edit"]')?.addEventListener("click", () => openInvoiceForm(state, inv));
    el.querySelector<HTMLButtonElement>('[data-act="mark-sent"]')?.addEventListener("click", () => {
      store.updateInvoice(inv.id, { status: "sent", date_sent: new Date().toISOString().slice(0, 10) });
    });
    el.querySelector<HTMLButtonElement>('[data-act="mark-paid"]')?.addEventListener("click", () => {
      store.updateInvoice(inv.id, { status: "paid", paid_date: new Date().toISOString().slice(0, 10) });
    });
  });
}

function renderInvoiceCard(i: Invoice): string {
  const tone = i.status === "paid" ? "accent" : i.status === "overdue" ? "danger" : i.status === "sent" ? "info" : i.status === "part_paid" ? "warn" : "muted";
  const due = daysUntil(i.due_date);
  const overdueSoon = i.status === "sent" && due !== null && due < 0;
  const rowTone = overdueSoon ? "danger" : i.status === "paid" ? "accent" : tone;

  return `
    <div data-invoice-id="${escapeAttr(i.id)}" style="display:flex; flex-direction:column; gap:8px; padding:14px; background:var(--panel); border:1px solid var(--panel-border); border-radius:var(--r-md);">
      <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:10px;">
        <div style="flex:1; min-width:0;">
          <div class="mono" style="font-size:var(--fs-xs); color:var(--text-dim);">${escapeHtml(i.invoice_number)}</div>
          <div style="font-weight:600; font-size:var(--fs-md); margin-top:2px;">${escapeHtml(i.business)}</div>
        </div>
        <div style="text-align:right; flex-shrink:0;">
          <div class="kpi-value tabular" style="font-size:var(--fs-xl);">${gbp(i.amount_gbp)}</div>
          <div style="margin-top:2px;"><span class="badge ${rowTone}">${escapeHtml(i.status)}</span></div>
        </div>
      </div>
      <div class="muted" style="font-size:var(--fs-xs); display:flex; gap:10px; flex-wrap:wrap;">
        <span>Due ${formatDate(i.due_date)}</span>
        ${i.date_sent ? `<span>· Sent ${formatDate(i.date_sent)}</span>` : ""}
        ${i.paid_date ? `<span>· Paid ${formatDate(i.paid_date)}</span>` : ""}
        ${due !== null && due < 0 && i.status !== "paid" ? `<span style="color:#fda4a4;">· ${Math.abs(due)}d late</span>` : ""}
      </div>
      ${i.notes ? `<div class="muted" style="font-size:var(--fs-xs);">${escapeHtml(i.notes)}</div>` : ""}
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        ${i.status === "not_sent" ? `<button class="btn subtle tiny" data-act="mark-sent">Mark sent</button>` : ""}
        ${i.status !== "paid" ? `<button class="btn subtle tiny" data-act="mark-paid">Mark paid</button>` : ""}
        <button class="btn subtle tiny" data-act="edit" style="margin-left:auto;">Edit</button>
      </div>
    </div>
  `;
}

function openInvoiceForm(state: AppState, invoice: Invoice | null): void {
  const isEdit = !!invoice;
  const next = state.invoices.length + 1;
  const i: Invoice = invoice ?? {
    id: "",
    invoice_number: "GAS-" + String(next).padStart(3, "0"),
    business: "",
    amount_gbp: state.business.pilot_price_target_gbp,
    status: "not_sent",
    date_sent: "",
    due_date: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    paid_date: "",
    notes: "",
    linked_deal_id: null,
  };

  openModal({
    title: isEdit ? `Edit ${i.invoice_number}` : "New invoice",
    bodyHtml: `
      <div class="form-grid">
        <div class="form-row"><label># *</label><input type="text" id="i-num" value="${escapeAttr(i.invoice_number)}" /></div>
        <div class="form-row"><label>Business *</label><input type="text" id="i-business" value="${escapeAttr(i.business)}" /></div>
        <div class="form-row"><label>Amount £</label><input type="number" id="i-amount" min="0" step="25" value="${i.amount_gbp}" inputmode="numeric" /></div>
        <div class="form-row"><label>Status</label>
          <select id="i-status">
            ${state.invoice_statuses.map((s) => `<option value="${s}" ${i.status === s ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}
          </select>
        </div>
        <div class="form-row"><label>Date sent</label><input type="date" id="i-sent" value="${escapeAttr(i.date_sent)}" /></div>
        <div class="form-row"><label>Due</label><input type="date" id="i-due" value="${escapeAttr(i.due_date)}" /></div>
        <div class="form-row"><label>Paid</label><input type="date" id="i-paid" value="${escapeAttr(i.paid_date)}" /></div>
        <div class="form-row"><label>Linked deal</label>
          <select id="i-deal">
            <option value="">— none —</option>
            ${state.deals.map((d) => `<option value="${escapeAttr(d.id)}" ${i.linked_deal_id === d.id ? "selected" : ""}>${escapeHtml(d.business)}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="form-row"><label>Notes</label><textarea id="i-notes" rows="2">${escapeHtml(i.notes)}</textarea></div>
      ${isEdit ? '<button type="button" class="btn danger block" data-act="delete" style="margin-top:8px;">Delete invoice</button>' : ""}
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
        const num = (rootEl.querySelector("#i-num") as HTMLInputElement).value.trim();
        const business = (rootEl.querySelector("#i-business") as HTMLInputElement).value.trim();
        if (!num || !business) {
          (rootEl.querySelector(num ? "#i-business" : "#i-num") as HTMLInputElement).focus();
          return;
        }
        const payload = {
          invoice_number: num,
          business,
          amount_gbp: Number((rootEl.querySelector("#i-amount") as HTMLInputElement).value) || 0,
          status: (rootEl.querySelector("#i-status") as HTMLSelectElement).value as InvoiceStatus,
          date_sent: (rootEl.querySelector("#i-sent") as HTMLInputElement).value,
          due_date: (rootEl.querySelector("#i-due") as HTMLInputElement).value,
          paid_date: (rootEl.querySelector("#i-paid") as HTMLInputElement).value,
          linked_deal_id: ((rootEl.querySelector("#i-deal") as HTMLSelectElement).value || null),
          notes: (rootEl.querySelector("#i-notes") as HTMLTextAreaElement).value,
        };
        if (isEdit && invoice) store.updateInvoice(invoice.id, payload);
        else store.addInvoice(payload);
        (save?.closest(".modal-backdrop") as HTMLElement)?.remove();
      });
      del?.addEventListener("click", async () => {
        if (!invoice) return;
        const ok = await confirmDialog(`Delete ${invoice.invoice_number}?`);
        if (!ok) return;
        store.deleteInvoice(invoice.id);
        (del.closest(".modal-backdrop") as HTMLElement)?.remove();
      });
    },
  });
}
