import type { AppState, Deal } from "../types";
import { store } from "../store";
import { gbp, escapeHtml, escapeAttr } from "../utils";
import { openModal, confirmDialog } from "./modal";

// On mobile the pipeline is a horizontal-swipe board, but drag-and-drop
// is awkward on touch. So we expose a "Move" action on each card and
// keep drag-drop for tablet+ via a long-press fallback. For now: card
// tap → edit modal with stage dropdown. Simple, reliable, thumb-friendly.

export function renderPipeline(root: HTMLElement, state: AppState): void {
  const stages = state.pipeline_stages;
  const byStage = new Map<string, Deal[]>();
  for (const s of stages) byStage.set(s, []);
  for (const d of state.deals) {
    if (!byStage.has(d.stage)) byStage.set(d.stage, []);
    byStage.get(d.stage)!.push(d);
  }

  const totalDeals = state.deals.length;
  const totalValue = state.deals.reduce((s, d) => s + d.deal_value_gbp, 0);

  root.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:14px;">
      <div>
        <div class="muted" style="font-size:var(--fs-xs);">${totalDeals} deal · ${gbp(totalValue)}</div>
      </div>
      <button class="btn primary" data-act="add-deal">+ Deal</button>
    </div>

    <p class="muted" style="font-size:var(--fs-xs); margin-bottom:10px; line-height:1.5;">Tap a card to move it between stages.</p>

    <div class="pipeline-board">
      ${stages.map((stage) => {
        const deals = byStage.get(stage) ?? [];
        const colValue = deals.reduce((s, d) => s + d.deal_value_gbp, 0);
        return `
          <div class="pipeline-col" data-stage="${escapeAttr(stage)}">
            <div class="pipeline-col-header">
              <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(stage)}</span>
              <span class="count" title="${gbp(colValue)}">${deals.length}</span>
            </div>
            ${deals.length === 0
              ? `<div class="muted" style="font-size:var(--fs-xs); text-align:center; padding:14px 4px;">—</div>`
              : deals.map((d) => renderDealCard(d)).join("")}
          </div>
        `;
      }).join("")}
    </div>
  `;

  root.querySelector<HTMLButtonElement>('[data-act="add-deal"]')?.addEventListener("click", () => openDealForm(state, null));

  root.querySelectorAll<HTMLElement>(".pipeline-card").forEach((card) => {
    card.addEventListener("click", () => {
      const id = card.dataset.dealId;
      if (!id) return;
      const deal = store.getState().deals.find((d) => d.id === id);
      if (deal) openDealForm(store.getState(), deal);
    });
  });
}

function renderDealCard(d: Deal): string {
  return `
    <div class="pipeline-card" data-deal-id="${escapeAttr(d.id)}">
      <div class="title">${escapeHtml(d.business)}</div>
      <div class="meta">
        <span class="tabular">${gbp(d.deal_value_gbp)}</span>
        <span class="muted">${d.probability}%</span>
      </div>
      ${d.notes ? `<div class="muted" style="font-size:var(--fs-xs); margin-top:6px; line-height:1.3;">${escapeHtml(d.notes.slice(0, 80))}${d.notes.length > 80 ? "…" : ""}</div>` : ""}
    </div>
  `;
}

function openDealForm(state: AppState, deal: Deal | null): void {
  const isEdit = !!deal;
  const d: Deal = deal ?? {
    id: "",
    business: "",
    lead_id: null,
    stage: state.pipeline_stages[0] ?? "Lead identified",
    deal_value_gbp: state.business.pilot_price_target_gbp,
    probability: 20,
    invoice_status: "not_sent",
    close_target: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    notes: "",
  };

  openModal({
    title: isEdit ? `Move / edit deal` : "New deal",
    bodyHtml: `
      <div class="form-grid">
        <div class="form-row" style="grid-column:1/-1;"><label>Business *</label><input type="text" id="d-business" value="${escapeAttr(d.business)}" /></div>
        <div class="form-row"><label>Value £</label><input type="number" id="d-value" min="0" step="25" value="${d.deal_value_gbp}" inputmode="numeric" /></div>
        <div class="form-row"><label>Probability %</label><input type="number" id="d-prob" min="0" max="100" step="5" value="${d.probability}" inputmode="numeric" /></div>
        <div class="form-row" style="grid-column:1/-1;"><label>Stage</label>
          <select id="d-stage">
            ${state.pipeline_stages.map((s) => `<option value="${escapeAttr(s)}" ${d.stage === s ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}
          </select>
        </div>
        <div class="form-row"><label>Close target</label><input type="date" id="d-close" value="${escapeAttr(d.close_target)}" /></div>
        <div class="form-row"><label>Invoice</label>
          <select id="d-inv">
            ${state.invoice_statuses.map((s) => `<option value="${s}" ${d.invoice_status === s ? "selected" : ""}>${escapeHtml(s)}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="form-row"><label>Notes</label><textarea id="d-notes" rows="3">${escapeHtml(d.notes)}</textarea></div>
      ${isEdit ? '<button type="button" class="btn danger block" data-act="delete" style="margin-top:8px;">Delete deal</button>' : ""}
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
        const business = (rootEl.querySelector("#d-business") as HTMLInputElement).value.trim();
        if (!business) {
          (rootEl.querySelector("#d-business") as HTMLInputElement).focus();
          return;
        }
        const payload = {
          business,
          lead_id: d.lead_id,
          stage: (rootEl.querySelector("#d-stage") as HTMLSelectElement).value,
          deal_value_gbp: Number((rootEl.querySelector("#d-value") as HTMLInputElement).value) || 0,
          probability: Math.max(0, Math.min(100, Number((rootEl.querySelector("#d-prob") as HTMLInputElement).value) || 0)),
          invoice_status: (rootEl.querySelector("#d-inv") as HTMLSelectElement).value as Deal["invoice_status"],
          close_target: (rootEl.querySelector("#d-close") as HTMLInputElement).value,
          notes: (rootEl.querySelector("#d-notes") as HTMLTextAreaElement).value,
        };
        if (isEdit && deal) store.updateDeal(deal.id, payload);
        else store.addDeal(payload);
        (save?.closest(".modal-backdrop") as HTMLElement)?.remove();
      });
      del?.addEventListener("click", async () => {
        if (!deal) return;
        const ok = await confirmDialog(`Delete deal "${deal.business}"?`);
        if (!ok) return;
        store.deleteDeal(deal.id);
        (del.closest(".modal-backdrop") as HTMLElement)?.remove();
      });
    },
  });
}
